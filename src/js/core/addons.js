/* Salotto — client del protocollo addon di Stremio. */
'use strict';

/* ---------- Addon (protocollo Stremio) ---------- */
var CINEMETA_ID = 'com.linvo.cinemeta';
var CINEMETA_URL = 'https://v3-cinemeta.strem.io/manifest.json';
// copia minima del manifest di Cinemeta, usata se al primo avvio la rete non risponde
var CINEMETA_FALLBACK = {
  id: CINEMETA_ID, version: '3.0.0', name: 'Cinemeta',
  resources: ['catalog', 'meta'], types: ['movie', 'series'], idPrefixes: ['tt'],
  catalogs: [
    { type: 'movie', id: 'top', name: 'Popolari', extra: [{ name: 'search' }, { name: 'skip' }] },
    { type: 'series', id: 'top', name: 'Popolari', extra: [{ name: 'search' }, { name: 'skip' }] },
    { type: 'movie', id: 'imdbRating', name: 'In evidenza', extra: [{ name: 'skip' }] },
    { type: 'series', id: 'imdbRating', name: 'In evidenza', extra: [{ name: 'skip' }] }
  ]
};
var DEFAULT_ADDONS = [
  'https://opensubtitles-v3.strem.io/manifest.json'  // sottotitoli (ufficiale)
];

function isCinemeta(a) { return a && a.manifest && a.manifest.id === CINEMETA_ID; }

var Addons = {
  list: [],      // [{ transportUrl, manifest, fixed? }]
  version: 0,    // cambia quando la lista cambia, così la home si ricarica

  init: function () {
    var saved = Store.get('addons', null);
    if (saved && saved.length) { this.list = saved; this.ensureCinemeta(); return Promise.resolve(); }
    return this.resetDefaults();
  },
  /* Cinemeta è sempre presente: fornisce schede, stagioni ed episodi (ID IMDb). */
  ensureCinemeta: function () {
    var self = this;
    var c = this.list.filter(isCinemeta)[0];
    if (!c) {
      c = { transportUrl: CINEMETA_URL, manifest: CINEMETA_FALLBACK };
      this.list.push(c);
    }
    c.fixed = true;
    Store.set('addons', this.list);
    if (!this._cmFetched) {
      this._cmFetched = true;
      fetchJSON(CINEMETA_URL).then(function (m) {
        if (m && m.id === CINEMETA_ID) { c.manifest = m; Store.set('addons', self.list); }
      }, function (e) { Log.error('cinemeta manifest', e.message); });
    }
  },
  resetDefaults: function () {
    var self = this;
    this.list = [];
    var chain = Promise.resolve();
    DEFAULT_ADDONS.forEach(function (u) {
      chain = chain.then(function () { return self.add(u, true); })
        .catch(function (e) { Log.error('addon predefinito', u, e.message); });
    });
    return chain.then(function () { self.save(); });
  },
  save: function () { this.ensureCinemeta(); Store.set('addons', this.list); this.version++; },

  normalizeUrl: function (url) {
    url = String(url || '').trim();
    if (url.indexOf('stremio://') === 0) url = 'https://' + url.slice('stremio://'.length);
    if (!/^https?:\/\//.test(url)) url = 'https://' + url;
    if (!/manifest\.json$/.test(url.split('?')[0])) url = url.replace(/\/+$/, '') + '/manifest.json';
    return url;
  },
  add: function (url, silent) {
    var self = this;
    url = this.normalizeUrl(url);
    return fetchJSON(url).then(function (m) {
      if (!m || !m.id || !m.resources) throw new Error('non è un manifest valido');
      self.list = self.list.filter(function (a) { return a.manifest.id !== m.id; });
      self.list.push({ transportUrl: url, manifest: m });
      if (!silent) self.save();
      Log.info('addon aggiunto', m.name, url);
      return m;
    });
  },
  remove: function (i) { if (this.list[i] && this.list[i].fixed) return; this.list.splice(i, 1); this.save(); },
  setAll: function (arr) { this.list = arr; this.save(); },

  base: function (a) { return a.transportUrl.split('?')[0].replace(/\/manifest\.json$/, ''); },
  url: function (a, resource, type, id, extra) {
    var enc = function (s) { return encodeURIComponent(s).replace(/%3A/gi, ':'); };
    var u = this.base(a) + '/' + resource + '/' + enc(type) + '/' + enc(id);
    if (extra) u += '/' + extra;
    return u + '.json';
  },
  supports: function (a, resource, type, id) {
    var m = a.manifest, res = m.resources || [];
    for (var i = 0; i < res.length; i++) {
      var r = res[i];
      var name = typeof r === 'string' ? r : r.name;
      if (name !== resource) continue;
      var types = (typeof r === 'object' && r.types) || m.types || [];
      var prefixes = (typeof r === 'object' && r.idPrefixes) || m.idPrefixes;
      if (types.indexOf(type) < 0) continue;
      if (id && prefixes && prefixes.length) {
        var ok = prefixes.some(function (p) { return id.indexOf(p) === 0; });
        if (!ok) continue;
      }
      return true;
    }
    return false;
  },
  catalogExtras: function (c) {
    var names = [], required = [];
    (c.extra || []).forEach(function (e) { names.push(e.name); if (e.isRequired) required.push(e.name); });
    (c.extraSupported || []).forEach(function (n) { names.push(n); });
    (c.extraRequired || []).forEach(function (n) { required.push(n); });
    return { names: names, required: required };
  },
  /* section: 'all' | 'movie' | 'series' | 'tv' */
  homeCatalogs: function (section) {
    var out = [], self = this;
    var want = { movie: ['movie'], series: ['series'], tv: ['tv', 'channel'] }[section || 'all'] || null;
    this.ordered().forEach(function (a) {
      if (isCinemeta(a) && out.length) return;   // Cinemeta solo se nessun altro addon ha cataloghi
      (a.manifest.catalogs || []).forEach(function (c) {
        if (self.catalogExtras(c).required.length) return;
        if (want && want.indexOf(c.type) < 0) return;
        out.push({ addon: a, type: c.type, id: c.id,
          title: (c.name || c.id) + (want ? '' : ' · ' + typeLabel(c.type)) });
      });
    });
    return out.slice(0, want ? 24 : 16);
  },
  /* Cinemeta c'è sempre, in coda: gli altri addon possono trovare poco o coprire solo un tipo */
  searchCatalogs: function () {
    var out = [], self = this;
    this.ordered().forEach(function (a) {
      (a.manifest.catalogs || []).forEach(function (c) {
        var ex = self.catalogExtras(c);
        if (ex.names.indexOf('search') < 0) return;
        if (ex.required.some(function (n) { return n !== 'search'; })) return;
        out.push({ addon: a, type: c.type, id: c.id,
          title: typeLabel(c.type) + ' · ' + (a.manifest.name || '') });
      });
    });
    return out;
  },
  /* altri addon prima, Cinemeta in coda (fa da riserva) */
  ordered: function () {
    return this.list.filter(function (a) { return !isCinemeta(a); }).concat(this.list.filter(isCinemeta));
  },
  _cache: {},
  catalog: function (a, type, id, extra) {
    var url = this.url(a, 'catalog', type, id, extra), c = this._cache[url], self = this;
    if (c && Date.now() - c.t < 20 * 60 * 1000) return Promise.resolve(c.metas);
    return fetchJSON(url).then(function (r) {
      var metas = (r && r.metas) || [];
      metas.forEach(function (m) { m.type = m.type || type; });
      self._cache[url] = { t: Date.now(), metas: metas };
      return metas;
    });
  },
  meta: function (type, id) {
    var cands = this.ordered().filter(function (a) { return Addons.supports(a, 'meta', type, id); });
    var i = 0;
    function next() {
      if (i >= cands.length) return Promise.resolve(null);
      var a = cands[i++];
      return fetchJSON(Addons.url(a, 'meta', type, id)).then(function (r) {
        return (r && r.meta) ? r.meta : next();
      }, function (e) { Log.error('meta', a.manifest.name, e.message); return next(); });
    }
    return next();
  },
  /* le richieste delle sorgenti di un titolo: [{ addon, reply }], reply → elenco, o null se l'addon non risponde.
   * Per 10 minuti si riusano, anche se ancora in corso: la scheda le fa partire in anticipo
   * e alla pressione di "Guarda ora" le risposte ci sono già. */
  _asked: {},
  askStreams: function (type, id) {
    var self = this, key = this.version + '|' + type + '|' + id, now = Date.now(), old = this._asked[key], t0 = now;
    for (var k in this._asked) if (now - this._asked[k].t > 10 * 60 * 1000) delete this._asked[k];
    if (old && this._asked[key]) return old.list;
    var cands = this.list.filter(function (a) { return Addons.supports(a, 'stream', type, id); });
    Log.info('stream: chiedo a', cands.length, 'addon per', type, id);
    var entry = { t: now }, any = false;
    entry.list = cands.map(function (a) {
      return { addon: a, reply: fetchJSON(Addons.url(a, 'stream', type, id), null, 25000).then(function (r) {
        var list = (r && r.streams) || [];
        if (list.length) any = true;
        Log.info('stream:', a.manifest.name, list.length, 'sorgenti in', Date.now() - t0, 'ms');
        return list;
      }, function (e) {
        Log.error('stream', a.manifest.name, e.message);
        if (self._asked[key] === entry) delete self._asked[key];   // la prossima volta si richiede
        return null;
      }) };
    });
    this._asked[key] = entry;
    Promise.all(entry.list.map(function (x) { return x.reply; })).then(function () {
      if (!any && self._asked[key] === entry) delete self._asked[key];
    });
    return entry.list;
  },
  /* chiama onResult(addon, streams) man mano che ogni addon risponde */
  streams: function (type, id, onResult) {
    var asked = this.askStreams(type, id);
    return Promise.all(asked.map(function (x) {
      return x.reply.then(function (streams) { if (streams) onResult(x.addon, streams); });
    })).then(function () { return asked.length; });
  },
  subtitles: function (type, id) {
    var cands = this.list.filter(function (a) { return Addons.supports(a, 'subtitles', type, id); });
    return Promise.all(cands.map(function (a) {
      return fetchJSON(Addons.url(a, 'subtitles', type, id)).then(function (r) {
        return ((r && r.subtitles) || []).map(function (s) {
          return { url: s.url, lang: s.lang || '', id: s.id, source: a.manifest.name };
        });
      }, function (e) { Log.error('subtitles', a.manifest.name, e.message); return []; });
    })).then(function (lists) { return [].concat.apply([], lists); });
  }
};
