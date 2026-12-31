/* Salotto — persistenza su localStorage. */
'use strict';

/* ---------- Storage ---------- */
var Store = {
  /* Con un ospite sul divano la cronologia si scrive solo qui, in memoria: { chiave: JSON, o null se tolta }.
   * Quando si alza (o l'app si chiude) sparisce e torna tutto com'era. null: nessun ospite. */
  guest: null,
  HISTORY: /^(progress|seen|searches|library\.hidden|lastStream|tmdbIds|tonight\.(dismissed|recent|last)|tv\.(last|prev))(\.|$)/,
  temp: function (k) { return this.guest && this.HISTORY.test(k); },
  /* esegue fn sui dati veri anche con un ospite: per ciò che deve restare, come togliere una persona */
  raw: function (fn) {
    var g = this.guest;
    this.guest = null;
    try { fn(); } finally { this.guest = g; }
  },
  get: function (k, def) {
    try {
      if (this.temp(k) && k in this.guest) return this.guest[k] === null ? def : JSON.parse(this.guest[k]);
      var v = localStorage.getItem('salotto.' + k);
      return v === null ? def : JSON.parse(v);
    } catch (e) { return def; }
  },
  set: function (k, v) {
    if (this.temp(k)) { this.guest[k] = JSON.stringify(v); return; }
    try { localStorage.setItem('salotto.' + k, JSON.stringify(v)); }
    catch (e) { Log.error('storage', e.message); }
  },
  del: function (k) {
    if (this.temp(k)) { this.guest[k] = null; return; }
    try { localStorage.removeItem('salotto.' + k); } catch (e) {}
  }
};

/* ---------- Vault ----------
 * Copia sicura su IndexedDB per i dati che non si possono perdere (i token che cambiano a ogni rinnovo).
 * localStorage arriva sul disco anche minuti dopo: se nel frattempo il TV chiude l'app (per esempio
 * per aggiornarla) torna il valore vecchio. Qui la promessa si risolve a scrittura avvenuta.
 * Non fallisce mai e non aspetta più di 3 s: senza IndexedDB si continua col solo localStorage. */
var Vault = {
  run: function (mode, fn) {
    return withTimeout(new Promise(function (resolve, reject) {
      var open = indexedDB.open('salotto', 1);
      open.onupgradeneeded = function () { open.result.createObjectStore('vault'); };
      open.onerror = function () { reject(open.error || new Error('apertura')); };
      open.onsuccess = function () {
        var db = open.result;
        try {
          var tx = db.transaction('vault', mode), req = fn(tx.objectStore('vault'));
          tx.oncomplete = function () { db.close(); resolve(req.result); };
          tx.onabort = tx.onerror = function () { db.close(); reject(tx.error || new Error('scrittura')); };
        } catch (e) { db.close(); reject(e); }
      };
    }), 3000, 'IndexedDB').then(null, function (e) { Log.error('vault', e && e.message); });
  },
  get: function (k) { return this.run('readonly', function (s) { return s.get(k); }); },
  set: function (k, v) { return this.run('readwrite', function (s) { return s.put(v, k); }); },
  del: function (k) { return this.run('readwrite', function (s) { return s.delete(k); }); }
};
