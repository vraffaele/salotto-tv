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
var StreamServer = {
  PORT: 11470,

  base: function () { return Store.get('streamServer', ''); },
  setBase: function (b) { if (b) Store.set('streamServer', b); else Store.del('streamServer'); },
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
    return fetchJSON(base + '/stats.json', null, ms || 4000).then(function (r) {
      if (!r || typeof r !== 'object') throw new Error('risposta inattesa');
      return Object.keys(r).length;
    });
  },

  isTorrent: function (s) { return !!(s && s.infoHash && /^[0-9a-f]{40}$/i.test(s.infoHash)); },
  isHttp: function (s) { return !!(s && s.url && /^https?:\/\//i.test(s.url)); },
  canPlay: function (s) { return this.isHttp(s) || (this.isTorrent(s) && !!this.base()); },

  directUrl: function (s) {
    var idx = typeof s.fileIdx === 'number' && s.fileIdx >= 0 ? s.fileIdx : -1;
    return this.base() + '/' + s.infoHash.toLowerCase() + '/' + idx;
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
   * onProgress({ peers, speed }) viene chiamato ogni ~1,5 s. Restituisce una Promise
   * con un metodo cancel(). Si usa XHR perché fetch su Chromium 56 non si può interrompere. */
  warm: function (s, onProgress, ms) {
    var self = this, url = this.directUrl(s), xhr = new XMLHttpRequest(), poll = null, timer = null, done = false;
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
        if (xhr.status >= 200 && xhr.status < 300) finish();
        else finish(new Error(xhr.status ? 'il server risponde HTTP ' + xhr.status : 'server non raggiungibile'));
      };
      xhr.onerror = function () { finish(new Error('server di streaming non raggiungibile')); };
      xhr.open('GET', url, true);
      xhr.send();
      timer = setTimeout(function () { finish(new Error('nessun peer ha risposto in tempo')); }, ms || 90000);
      if (onProgress) poll = setInterval(function () {
        fetchJSON(statsUrl, null, 2500).then(function (st) {
          if (!done && st) onProgress({ peers: st.peers || 0, speed: st.downloadSpeed || 0 });
        }, function () {});
      }, 1500);
      cancel = function () { finish(new Error('annullato')); };
    });
    pr.cancel = function () { cancel(); };
    Log.info('torrent: avvio', s.infoHash, 'su', self.base());
    return pr;
  },

  /* ---- ricerca automatica nella rete di casa ---- */
  localIp: function () {
    try {
      if (window.webapis && webapis.network && webapis.network.getIp) {
        var ip = webapis.network.getIp();
        if (/^\d+\.\d+\.\d+\.\d+$/.test(ip || '')) return Promise.resolve(ip);
      }
    } catch (e) { Log.error('getIp', e.message); }
    // nel browser del PC (e se l'API Samsung non c'è): indirizzo locale dai candidati WebRTC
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
          if (m && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(m[1])) done(m[1]);
        };
        pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }, function () { done(null); });
      } catch (e) { done(null); }
      setTimeout(function () { done(null); }, 2500);
    });
  },
  /* prova tutti gli indirizzi della sottorete del TV (x.y.z.1–254) a gruppi; il primo che risponde vince */
  detect: function (onProgress) {
    var self = this;
    return this.localIp().then(function (ip) {
      if (!ip) throw new Error('non riesco a leggere l\'indirizzo IP del TV');
      var pre = ip.split('.').slice(0, 3).join('.') + '.', hosts = [], i;
      for (i = 1; i < 255; i++) if (pre + i !== ip) hosts.push(pre + i);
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
      Log.info('server streaming: cerco in', pre + '0/24');
      return batch();
    });
  }
};
