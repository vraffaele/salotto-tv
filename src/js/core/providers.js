/* Salotto — "dove si guarda": servizi in abbonamento (Netflix, Prime Video…) e le loro app sul TV.
 *
 * Fonte dei dati: TMDB /watch/providers (dati JustWatch), regione Italia, con la chiave API
 * dell'utente salvata nelle impostazioni. TMDB dice su quali servizi c'è il titolo,
 * ma non dà il codice del titolo dentro il servizio: per ora Salotto apre l'app giusta
 * e il titolo lo si cerca lì. */
'use strict';

var Services = {
  REGION: 'IT',
  TTL: 24 * 3600 * 1000,
  /* tmdb: id dei provider TMDB; name: riconosce il nome del provider o dell'app;
   * apps: id Tizen noti, provati in ordine se il nome non basta. */
  LIST: [
    { key: 'netflix', label: 'Netflix', tmdb: [8, 1796, 175], name: /netflix/i,
      apps: ['org.tizen.netflix-app', '3201907018807', '11101200001'] },
    { key: 'prime', label: 'Prime Video', tmdb: [119, 9, 2100], name: /prime ?video|amazon/i,
      apps: ['org.tizen.primevideo', 'evKhCgZelL.AmazonIgnitionLauncher2', '3201910019365', '3201512006785'] },
    { key: 'disney', label: 'Disney+', tmdb: [337], name: /disney/i,
      apps: ['MCmYXNxgcu.DisneyPlus', '3201901017640'] },
    { key: 'max', label: 'HBO Max', tmdb: [1899, 384], name: /^(hbo ?)?max\b|hbo max/i, apps: [] },
    { key: 'now', label: 'NOW', tmdb: [39], name: /^now( tv)?$/i, apps: [] },
    { key: 'apple', label: 'Apple TV+', tmdb: [350, 2], name: /apple ?tv/i, apps: ['3201807016597'] },
    { key: 'paramount', label: 'Paramount+', tmdb: [531], name: /paramount/i, apps: [] },
    { key: 'raiplay', label: 'RaiPlay', tmdb: [222], name: /raiplay/i, apps: [] },
    { key: 'infinity', label: 'Mediaset Infinity', tmdb: [359, 110], name: /infinity/i, apps: [] },
    { key: 'timvision', label: 'TIMVISION', tmdb: [109], name: /timvision/i, apps: [] },
    { key: 'discovery', label: 'discovery+', tmdb: [524, 510], name: /discovery/i, apps: [] }
  ],
  cache: {},

  key: function () { return String(Store.get('tmdbKey', '') || '').trim(); },
  setKey: function (k) { Store.set('tmdbKey', String(k || '').trim()); this.cache = {}; },
  /* servizi pagati scelti dall'utente (chiavi di LIST) */
  mine: function () { return Store.get('myServices', []); },
  isMine: function (k) { return this.mine().indexOf(k) >= 0; },
  toggle: function (k) {
    var m = this.mine(), i = m.indexOf(k);
    if (i >= 0) m.splice(i, 1); else m.push(k);
    Store.set('myServices', m);
  },
  byKey: function (k) { return this.LIST.filter(function (s) { return s.key === k; })[0] || null; },
  /* servizio della nostra lista per un provider TMDB */
  match: function (p) {
    return this.LIST.filter(function (s) {
      return s.tmdb.indexOf(p.provider_id) >= 0 || s.name.test(p.provider_name || '');
    })[0] || null;
  },

  tmdb: function (path) {
    var k = this.key();
    if (!k) return Promise.reject(new Error('manca la chiave TMDB'));
    var url = 'https://api.themoviedb.org/3' + path, opts = {};
    if (k.length > 40) opts.headers = { Authorization: 'Bearer ' + k };   // token "lettura" v4
    else url += (url.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + encodeURIComponent(k);
    return fetchJSON(url, opts, 10000);
  },
  /* Controlla la chiave (usata dalle impostazioni). */
  check: function () { return this.tmdb('/configuration'); },

  /* Servizi in abbonamento (o gratuiti) su cui c'è il titolo in Italia: [{ service, provider, link }].
   * Solo quelli scelti nelle impostazioni, nell'ordine in cui TMDB li mette. */
  lookup: function (meta) {
    var self = this, id = imdbId(meta);
    if (!id || !this.key() || !this.mine().length) return Promise.resolve([]);
    var mem = this.cache[id] || Store.get('wp.' + id, null);
    var done = mem && Date.now() - mem.at < this.TTL ? Promise.resolve(mem.r) : this.fetch(id, meta.type).then(function (r) {
      var c = { at: Date.now(), r: r };
      self.cache[id] = c; Store.set('wp.' + id, c);
      return r;
    });
    return done.then(function (r) {
      var out = [], seen = {};
      [].concat(r.flatrate || [], r.free || [], r.ads || []).forEach(function (p) {
        var s = self.match(p);
        if (!s || seen[s.key] || !self.isMine(s.key)) return;
        seen[s.key] = true;
        out.push({ service: s, provider: p.provider_name, link: r.link });
      });
      return out;
    }, function (e) { Log.info('dove si guarda', id, e.message); return []; });
  },
  fetch: function (imdb, type) {
    var self = this;
    return this.tmdb('/find/' + imdb + '?external_source=imdb_id').then(function (f) {
      var hit = type === 'series' ? (f.tv_results || [])[0] : (f.movie_results || [])[0];
      hit = hit || (f.movie_results || [])[0] || (f.tv_results || [])[0];
      if (!hit) return {};
      var kind = (f.tv_results || [])[0] === hit ? 'tv' : 'movie';
      return self.tmdb('/' + kind + '/' + hit.id + '/watch/providers').then(function (w) {
        return (w.results && w.results[self.REGION]) || {};
      });
    });
  },

  /* ---------- App sul TV ---------- */
  appsInfo: null,
  /* Elenco delle app installate (una volta sola). Nel browser: vuoto. */
  installed: function () {
    var self = this;
    if (this.appsInfo) return Promise.resolve(this.appsInfo);
    return new Promise(function (resolve) {
      try {
        tizen.application.getAppsInfo(function (list) {
          self.appsInfo = list || [];
          Log.info('app installate', self.appsInfo.length);
          resolve(self.appsInfo);
        }, function (e) { Log.error('getAppsInfo', e.message); resolve([]); });
      } catch (e) { resolve([]); }
    });
  },
  /* Id dell'app Tizen per un servizio, o null se non è installata. */
  appFor: function (s) {
    return this.installed().then(function (list) {
      var ids = list.map(function (a) { return a.id; });
      for (var i = 0; i < s.apps.length; i++) if (ids.indexOf(s.apps[i]) >= 0) return s.apps[i];
      var byName = list.filter(function (a) { return s.name.test(a.name || ''); })[0];
      return byName ? byName.id : null;
    });
  },
  /* Apre l'app del servizio. Risolve con l'id lanciato. */
  open: function (s) {
    return this.appFor(s).then(function (appId) {
      if (!appId) throw new Error(s.label + ' non è installata sul TV');
      return new Promise(function (resolve, reject) {
        Log.info('apro', s.label, appId);
        try {
          tizen.application.launch(appId, function () { resolve(appId); },
            function (e) { reject(new Error(e.message || e.name)); });
        } catch (e) { reject(e); }
      });
    });
  }
};
