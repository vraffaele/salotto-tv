/* Salotto — persistenza su localStorage. */
'use strict';

/* ---------- Storage ---------- */
var Store = {
  get: function (k, def) {
    try {
      var v = localStorage.getItem('salotto.' + k);
      return v === null ? def : JSON.parse(v);
    } catch (e) { return def; }
  },
  set: function (k, v) {
    try { localStorage.setItem('salotto.' + k, JSON.stringify(v)); }
    catch (e) { Log.error('storage', e.message); }
  },
  del: function (k) { try { localStorage.removeItem('salotto.' + k); } catch (e) {} }
};
