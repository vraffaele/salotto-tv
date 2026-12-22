/* Salotto — server di streaming (quello di Stremio, sul PC di casa) per le sorgenti torrent. */
'use strict';

/* ---------- Server di streaming ----------
 * Le sorgenti torrent degli addon non hanno un link HTTP ma un infoHash (e un fileIdx).
 * Il server di streaming di Stremio (incluso in Stremio per PC, porta 11470) scarica il
 * torrent e lo espone come normale file HTTP con supporto ai Range, che AVPlay sa leggere:
 *   http://<pc>:11470/<infoHash>/<fileIdx>       (fileIdx -1 = lo sceglie il server)
 * In modalità "compatibile" il server converte il video in HLS:
 *   http://<pc>:11470/hlsv2/<id>/master.m3u8?mediaURL=<link sopra>&videoCodecs=…
 * Gli endpoint dei video e /stats.json rispondono con Access-Control-Allow-Origin: *.
 */
/* Richiesta JSON al server di streaming con XHR, che (a differenza di fetch su Chromium 56)
 * si può interrompere davvero: allo scadere del tempo la connessione viene chiusa.
 * Con fetch la promessa scadeva ma la richiesta restava aperta: il TV apre al massimo 6
 * connessioni verso lo stesso indirizzo, e con il server lento quelle rimaste appese
 * bloccavano in coda i controlli successivi, che scadevano a loro volta ("PC spento"). */
function serverJSON(url, opts, ms) {
  opts = opts || {};
  return new Promise(function (resolve, reject) {
    var xhr = new XMLHttpRequest(), done = false;
    serverJSON.open++;
    function end(err, val) {
      if (done) return;
      done = true;
      serverJSON.open--;
      clearTimeout(t);
      if (err) { try { xhr.abort(); } catch (e) {} reject(err); } else resolve(val);
    }
    var t = setTimeout(function () { end(new Error('timeout: ' + url)); }, ms || 15000);
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) { end(new Error('HTTP ' + xhr.status + ' ' + url)); return; }
      var v;
      try { v = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { end(new Error('risposta non JSON')); return; }
      end(null, v);
    };
    xhr.onerror = function () { end(new Error('rete: ' + url)); };
    try {
      xhr.open(opts.method || 'GET', url, true);
      var hd = opts.headers || {};
      Object.keys(hd).forEach(function (k) { xhr.setRequestHeader(k, hd[k]); });
      xhr.send(opts.body || null);
    } catch (e) { end(e); }
  });
}

serverJSON.open = 0;   // richieste al PC ancora in corso (per il log)

var StreamServer = {
  PORT: 11470,

  base: function () { return Store.get('streamServer', ''); },
  setBase: function (b) {
    if (b) Store.set('streamServer', b); else Store.del('streamServer');
    this.checkedAt = 0;
    if (b) this.probe(); else this.setState('none');
  },
  /* 'direct' (file originale) oppure 'hls' (conversione sul PC) */
  mode: function () { return Store.get('torrentMode', 'direct'); },
  setMode: function (m) { Store.set('torrentMode', m === 'hls' ? 'hls' : 'direct'); },

  /* "192.168.1.11" → "http://192.168.1.11:11470" */
  normalize: function (input) {
    var s = String(input || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    if (!/^https?:\/\/[^/]+:\d+/i.test(s)) s = s.replace(/^(https?:\/\/[^/]+)/i, '$1:' + this.PORT);
    return s;
  },

  /* risolve con il numero di torrent attivi se il server risponde, altrimenti rifiuta */
  check: function (base, ms) {
    return serverJSON(base + '/stats.json', null, ms || 4000).then(function (r) {
      if (!r || typeof r !== 'object') throw new Error('risposta inattesa');
      return Object.keys(r).length;
    });
  },

  /* ---------- il PC è acceso? ----------
   * state: 'none' (nessun server impostato) | 'unknown' | 'online' | 'offline'.
   * probe() chiede /stats.json con un timeout breve; finché il PC è spento riprova da solo
   * ogni 20 s, così quando lo si accende i torrent tornano disponibili senza fare nulla.
   * onState(fn) avvisa dei cambi di stato: fn(nuovo, precedente). */
  state: 'unknown', checkedAt: 0, listeners: [], pending: null, retryTimer: null, RETRY_MS: 20000,

  onState: function (fn) { this.listeners.push(fn); },
  setState: function (st, force) {
    var prev = this.state;
    this.state = st;
    if (st !== 'offline') { clearTimeout(this.retryTimer); this.retryTimer = null; }
    if (prev === st && !force) return;
    Log.info('server streaming:', prev, '→', st);
    this.listeners.forEach(function (fn) { try { fn(st, prev); } catch (e) { Log.error('onState', e.message); } });
  },
  /* esito di una verifica fatta altrove (es. Impostazioni); base: l'indirizzo verificato */
  report: function (ok, base) {
    if (base && base !== this.base()) return;
    this.checkedAt = Date.now(); this.setState(ok ? 'online' : 'offline');
    this.scheduleRetry();
  },
  /* risolve con lo stato; maxAge (ms) riusa un risultato recente invece di richiedere di nuovo */
  probe: function (maxAge) {
    var self = this, base = this.base();
    if (!base) { this.setState('none'); return Promise.resolve('none'); }
    if (maxAge && this.checkedAt && Date.now() - this.checkedAt < maxAge &&
      (this.state === 'online' || this.state === 'offline')) return Promise.resolve(this.state);
    if (this.pending) return this.pending;
    // il TV stesso è senza rete: inutile cercare il PC, e non è colpa sua
    if (!this.tvOnline()) {
      var was = this.noNet;
      this.noNet = true;
      this.checkedAt = Date.now();
      if (!was) { Log.error('rete del TV: non connessa'); this.logNet(); }
      this.setState('offline', !was);
      this.scheduleRetry();
      return Promise.resolve('offline');
    }
    // un solo controllo lento non basta per dire "spento": se il primo fallisce se ne fa un secondo
    // Nel log (tasto BLU) "rete" = il TV non raggiunge il PC; "timeout" = nessuna risposta in tempo.
    var once = function (ms) {
      var t0 = Date.now(), busy = serverJSON.open;
      return self.check(base, ms).then(function () { return 'online'; }, function (e) {
        Log.error('server streaming: controllo fallito dopo ' + (Date.now() - t0) + ' ms (' +
          (/^timeout/.test(e.message) ? 'timeout' : e.message) + ') · altre richieste al PC in corso: ' + busy);
        throw e;
      });
    };
    this.pending = once(3000).then(null, function () { return once(5000); })
      .then(null, function () { self.logNet(); return 'offline'; })
      .then(function (st) {
        self.pending = null;
        if (self.base() !== base) return self.probe();   // indirizzo cambiato nel frattempo
        self.checkedAt = Date.now();
        var wasOff = self.state === 'offline', wasNoNet = self.noNet;
        self.noNet = st === 'offline' && !self.tvOnline();
        self.setState(st, wasNoNet !== self.noNet);
        self.scheduleRetry();
        // appena il PC smette di rispondere, controllo se ha solo cambiato indirizzo
        if (st === 'offline' && !self.noNet && (!wasOff || wasNoNet)) self.relocate();
        return st;
      });
    return this.pending;
  },
  /* Il PC salvato non risponde: magari il router gli ha dato un altro IP. Cerca nella rete un
   * server di streaming e, se lo trova a un indirizzo diverso, lo salva. Al massimo una ricerca
   * ogni 5 minuti, se non è forzata (tasto Riprova). Risolve con il nuovo indirizzo o null. */
  relocating: null, relocatedAt: 0, moved: null,
  relocate: function (force) {
    var self = this, old = this.base();
    if (!old || this.noNet) return Promise.resolve(null);
    if (this.relocating) return this.relocating;
    if (!force && Date.now() - this.relocatedAt < 300000) return Promise.resolve(null);
    this.relocatedAt = Date.now();
    Log.info('server streaming:', old, 'non risponde, cerco il PC nella rete');
    this.relocating = this.detect().then(function (b) {
      self.relocating = null;
      if (!b || self.base() !== old) return null;
      if (b === old) { self.probe(); return null; }   // c'era, era solo lento
      Log.info('server streaming: il PC ora è a', b);
      self.moved = { from: old, to: b };
      self.setBase(b);
      return b;
    }, function (e) {
      self.relocating = null;
      Log.error('ricerca del PC', e.message);
      return null;
    });
    return this.relocating;
  },
  /* Il TV è connesso alla rete di casa? Con l'API Samsung (gateway raggiungibile),
   * altrimenti navigator.onLine. In caso di dubbio si considera connesso. */
  noNet: false,
  tvOnline: function () {
    try {
      var n = window.webapis && webapis.network;
      if (n && n.isConnectedToGateway) return !!n.isConnectedToGateway();
    } catch (e) {}
    return navigator.onLine !== false;
  },
  /* appena la rete del TV cambia (cavo, Wi-Fi), ricontrolla subito il PC */
  watchNet: function () {
    var self = this;
    function again(why) {
      Log.info('rete del TV:', why);
      self.checkedAt = 0;
      setTimeout(function () { self.probe(); }, 1500);   // lascia al TV il tempo di prendere l'indirizzo
    }
    try {
      if (window.webapis && webapis.network && webapis.network.addNetworkStateChangeListener) {
        webapis.network.addNetworkStateChangeListener(function (v) { again('evento ' + v); });
      }
    } catch (e) { Log.error('ascolto rete', e.message || e.name); }
    window.addEventListener('online', function () { again('online'); });
    window.addEventListener('offline', function () { again('offline'); });
  },
  /* stato della rete del TV, per capire dal log se il problema è il TV o il PC */
  logNet: function () {
    try {
      if (window.webapis && webapis.network) {
        var n = webapis.network;
        Log.info('rete del TV: tipo', n.getActiveConnectionType ? n.getActiveConnectionType() : '?',
          '· IP', n.getIp ? n.getIp() : '?', '· gateway', n.getGateway ? n.getGateway() : '?',
          '· connesso', n.isConnectedToGateway ? n.isConnectedToGateway() : '?');
      }
    } catch (e) { Log.error('rete del TV', e.message || e.name); }
  },
  scheduleRetry: function () {
    var self = this;
    clearTimeout(this.retryTimer);
    this.retryTimer = this.state === 'offline' ? setTimeout(function () { self.probe(); }, this.RETRY_MS) : null;
  },
  /* true se il PC risulta spento (ultima verifica fallita) */
  isOffline: function () { return this.state === 'offline'; },

  isTorrent: function (s) { return !!(s && s.infoHash && /^[0-9a-f]{40}$/i.test(s.infoHash)); },
  isHttp: function (s) { return !!(s && s.url && /^https?:\/\//i.test(s.url)); },
  canPlay: function (s) { return this.isHttp(s) || (this.isTorrent(s) && !!this.base()); },

  /* tracker e DHT indicati dall'addon (campo "sources", es. "tracker:udp://…", "dht:<hash>") */
  sources: function (s) {
    return (s.sources || []).filter(function (x) { return typeof x === 'string' && x; });
  },
  /* come i client ufficiali: i tracker vanno nell'URL come ?tr=…, così il server trova i peer prima */
  directUrl: function (s) {
    var idx = typeof s.fileIdx === 'number' && s.fileIdx >= 0 ? s.fileIdx : -1;
    var q = this.sources(s).map(function (x) { return 'tr=' + encodeURIComponent(x); });
    return this.base() + '/' + s.infoHash.toLowerCase() + '/' + idx + (q.length ? '?' + q.join('&') : '');
  },
  /* Se l'addon indica tracker, o non indica il file, registra il torrent sul server
   * (POST /<infoHash>/create, come fanno i client ufficiali). Senza fileIdx il server sceglie il
   * file giusto per l'episodio (guessFileIdx con stagione ed episodio), non solo il più grande:
   * serve per i torrent con la stagione intera. Il file scelto resta in s.fileIdx.
   * Non fallisce mai: in caso di errore si va avanti con il link semplice. */
  prepare: function (s, video) {
    var hash = s.infoHash.toLowerCase(), src = this.sources(s);
    var hasIdx = typeof s.fileIdx === 'number' && s.fileIdx >= 0;
    if (this.isHttp(s) || (!src.length && hasIdx)) return Promise.resolve(s);
    var body = { torrent: { infoHash: hash } };
    if (src.length) {
      var all = ['dht:' + hash].concat(src.map(function (x) { return /^(tracker|dht):/.test(x) ? x : 'tracker:' + x; }));
      body.peerSearch = { sources: all.filter(function (x, i) { return all.indexOf(x) === i; }), min: 40, max: 200 };
    }
    if (hasIdx) body.guessFileIdx = false;
    else {
      body.guessFileIdx = {};
      if (video && isFinite(video.season)) body.guessFileIdx.season = video.season;
      if (video && isFinite(video.episode)) body.guessFileIdx.episode = video.episode;
    }
    return serverJSON(this.base() + '/' + hash + '/create', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }, 20000).then(function (r) {
      if (!hasIdx && r && typeof r.guessedFileIdx === 'number' && r.guessedFileIdx >= 0) {
        s.fileIdx = r.guessedFileIdx;
        Log.info('torrent: file scelto dal server', r.guessedFileIdx);
      }
      return s;
    }, function (e) {
      Log.error('torrent create', e.message);
      return s;
    });
  },
  hlsUrl: function (s) {
    var id = s.infoHash.toLowerCase().slice(0, 12) + Date.now().toString(36);
    return this.base() + '/hlsv2/' + id + '/master.m3u8?mediaURL=' + encodeURIComponent(this.directUrl(s)) +
      '&videoCodecs=h264&videoCodecs=hevc&audioCodecs=aac&audioCodecs=ac3&audioCodecs=eac3&maxAudioChannels=6';
  },
  /* il link da dare al player */
  playUrl: function (s) {
    if (this.isHttp(s)) return s.url;
    return this.mode() === 'hls' ? this.hlsUrl(s) : this.directUrl(s);
  },

  /* Avvia il torrent sul server e aspetta che il file sia pronto (intestazioni HTTP ricevute),
   * così il player non va in timeout mentre il server cerca i peer.
   * Prima registra il torrent con prepare() (tracker, scelta del file per l'episodio video).
   * onProgress({ peers, speed }) viene chiamato ogni ~1,5 s. Restituisce una Promise
   * con un metodo cancel(). Si usa XHR perché fetch su Chromium 56 non si può interrompere.
   * minBytes: invece delle sole intestazioni aspetta che siano arrivati davvero dei dati. */
  warm: function (s, onProgress, ms, video, minBytes) {
    var self = this, url = '', xhr = new XMLHttpRequest(), poll = null, timer = null, done = false, polling = false;
    var cancel = function () {};
    var statsUrl = this.base() + '/' + s.infoHash.toLowerCase() + '/stats.json';
    var pr = new Promise(function (resolve, reject) {
      function finish(err) {
        if (done) return;
        done = true;
        clearInterval(poll); clearTimeout(timer);
        try { xhr.abort(); } catch (e) {}
        if (err) reject(err); else resolve(url);
      }
      xhr.onreadystatechange = function () {
        if (xhr.readyState < 2 || done) return;
        if (xhr.status >= 200 && xhr.status < 300) { if (!minBytes || xhr.readyState === 4) finish(); }
        else finish(new Error(xhr.status ? 'il server risponde HTTP ' + xhr.status : 'server non raggiungibile'));
      };
      if (minBytes) xhr.onprogress = function (e) { if (e.loaded >= minBytes) finish(); };
      xhr.onerror = function () {
        // un torrent che si interrompe non vuol dire che il PC sia spento: lo verifico
        self.checkedAt = 0;
        self.probe();
        finish(new Error('server di streaming non raggiungibile'));
      };
      self.prepare(s, video).then(function () {
        if (done) return;
        url = self.directUrl(s);
        xhr.open('GET', url, true);
        xhr.send();
      });
      timer = setTimeout(function () { finish(new Error('nessun peer ha risposto in tempo')); }, ms || 90000);
      if (onProgress) poll = setInterval(function () {
        if (polling) return;   // una sola richiesta di statistiche alla volta
        polling = true;
        serverJSON(statsUrl, null, 2500).then(function (st) {
          polling = false;
          if (!done && st) onProgress({ peers: st.peers || 0, speed: st.downloadSpeed || 0 });
        }, function () { polling = false; });
      }, 1500);
      cancel = function () { finish(new Error('annullato')); };
    });
    pr.cancel = function () { cancel(); };
    Log.info('torrent: avvio', s.infoHash, 'su', self.base());
    return pr;
  },

  /* ferma sul server un torrent che non serve più, così non toglie banda a quello in uso */
  drop: function (s) {
    serverJSON(this.base() + '/' + s.infoHash.toLowerCase() + '/remove', null, 5000).then(null, function () {});
  },

  /* ---- ricerca automatica nella rete di casa ---- */
  /* L'indirizzo del TV si legge in più modi, perché non tutti funzionano su ogni modello:
   * l'API Samsung (webapis.network.getIp), quella Tizen (systeminfo ETHERNET/WIFI_NETWORK)
   * e infine i candidati WebRTC (nel browser del PC). Risolve con l'IP o null. */
  localIp: function () {
    var ok = function (ip) { return /^\d+\.\d+\.\d+\.\d+$/.test(ip || '') && ip !== '0.0.0.0' && !/^127\./.test(ip); };
    try {
      if (window.webapis && webapis.network && webapis.network.getIp) {
        var ip = webapis.network.getIp();
        Log.info('IP del TV (webapis):', ip);
        if (ok(ip)) return Promise.resolve(ip);
      }
    } catch (e) { Log.error('getIp', e.message || e.name); }
    return this.tizenIp(ok).then(function (ip) { return ip || StreamServer.rtcIp(ok); });
  },
  tizenIp: function (ok) {
    if (!(window.tizen && tizen.systeminfo && tizen.systeminfo.getPropertyValue)) return Promise.resolve(null);
    function one(prop) {
      return new Promise(function (resolve) {
        var t = setTimeout(function () { resolve(null); }, 1500);
        try {
          tizen.systeminfo.getPropertyValue(prop, function (n) {
            clearTimeout(t);
            Log.info('IP del TV (' + prop + '):', n && n.ipAddress);
            resolve(n && ok(n.ipAddress) ? n.ipAddress : null);
          }, function (e) { clearTimeout(t); Log.error(prop, e && (e.message || e.name)); resolve(null); });
        } catch (e) { clearTimeout(t); Log.error(prop, e.message || e.name); resolve(null); }
      });
    }
    return one('ETHERNET_NETWORK').then(function (ip) { return ip || one('WIFI_NETWORK'); });
  },
  rtcIp: function (ok) {
    var RTC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!RTC) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var pc, found = false;
      function done(ip) {
        if (found) return; found = true;
        try { pc.close(); } catch (e) {}
        resolve(ip);
      }
      try {
        pc = new RTC({ iceServers: [] });
        pc.createDataChannel('x');
        pc.onicecandidate = function (ev) {
          var m = ev && ev.candidate && /(\d+\.\d+\.\d+\.\d+)/.exec(ev.candidate.candidate);
          if (m && ok(m[1]) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(m[1])) done(m[1]);
        };
        pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }, function () { done(null); });
      } catch (e) { done(null); }
      setTimeout(function () { done(null); }, 2500);
    });
  },
  /* Le sottoreti da provare, in ordine: quella del TV, quella del PC salvato (se il PC ha
   * cambiato indirizzo di solito resta nella stessa rete), poi le due più comuni dei router
   * di casa. Così la ricerca funziona anche se l'IP del TV non si riesce a leggere. */
  subnets: function (tvIp) {
    var out = [], m = /^https?:\/\/(\d+\.\d+\.\d+)\.\d+/.exec(this.base());
    function add(pre) { if (pre && out.indexOf(pre) < 0) out.push(pre); }
    if (tvIp) add(tvIp.split('.').slice(0, 3).join('.') + '.');
    if (m) add(m[1] + '.');
    if (!out.length) { add('192.168.1.'); add('192.168.0.'); }
    return out;
  },
  /* prova tutti gli indirizzi delle sottoreti (x.y.z.1–254) a gruppi; il primo che risponde vince.
   * Il PC salvato e i suoi vicini si provano per primi. */
  detect: function (onProgress) {
    var self = this;
    return this.localIp().then(function (ip) {
      var pres = self.subnets(ip), hosts = [], i, j, m = /^https?:\/\/(\d+\.\d+\.\d+\.\d+)/.exec(self.base());
      if (m) hosts.push(m[1]);
      for (j = 0; j < pres.length; j++) {
        for (i = 1; i < 255; i++) {
          var h = pres[j] + i;
          if (h !== ip && hosts.indexOf(h) < 0) hosts.push(h);
        }
      }
      var found = null, pos = 0, BATCH = 24;
      function batch() {
        if (found || pos >= hosts.length) return Promise.resolve(found);
        var part = hosts.slice(pos, pos + BATCH);
        pos += BATCH;
        if (onProgress) onProgress(Math.min(pos, hosts.length), hosts.length);
        return Promise.all(part.map(function (h) {
          var b = 'http://' + h + ':' + self.PORT;
          return self.check(b, 1500).then(function () { if (!found) found = b; }, function () {});
        })).then(batch);
      }
      Log.info('server streaming: IP del TV', ip || 'sconosciuto', '· cerco in', pres.map(function (p) { return p + '0/24'; }).join(', '));
      return batch();
    });
  }
};
