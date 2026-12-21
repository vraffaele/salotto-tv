/* Salotto — "dove si guarda": servizi in abbonamento (Netflix, Prime Video…) e le loro app sul TV.
 *
 * Fonti dei dati, con le chiavi API dell'utente salvate nelle impostazioni (regione Italia):
 * - Streaming Availability (movieofthenight, diretta o via RapidAPI): servizi E link al titolo,
 *   da cui si ricava il codice per aprire il titolo nell'app (deep link, sperimentale);
 * - TMDB /watch/providers (dati JustWatch): solo i servizi, quindi si apre l'app e basta.
 * Se ci sono tutte e due vince Streaming Availability. */
'use strict';

var Services = {
  REGION: 'IT',
  TTL: 24 * 3600 * 1000,
  /* tmdb: id dei provider TMDB; name: riconosce il nome del provider o dell'app;
   * apps: id Tizen noti, provati in ordine se il nome non basta. */
  LIST: [
    { key: 'netflix', label: 'Netflix', sa: 'netflix', tmdb: [8, 1796, 175], name: /netflix/i,
      apps: ['org.tizen.netflix-app', '3201907018807', '11101200001'] },
    { key: 'prime', label: 'Prime Video', sa: 'prime', tmdb: [119, 9, 2100], name: /prime ?video|amazon/i,
      apps: ['org.tizen.primevideo', 'evKhCgZelL.AmazonIgnitionLauncher2', '3201910019365', '3201512006785'] },
    { key: 'disney', label: 'Disney+', sa: 'disney', tmdb: [337], name: /disney/i,
      apps: ['MCmYXNxgcu.DisneyPlus', '3201901017640'] },
    { key: 'max', label: 'HBO Max', sa: 'hbo', tmdb: [1899, 384], name: /^(hbo ?)?max\b|hbo max/i, apps: [] },
    { key: 'now', label: 'NOW', sa: 'now', tmdb: [39], name: /^now( tv)?$/i, apps: [] },
    { key: 'apple', label: 'Apple TV+', sa: 'apple', tmdb: [350, 2], name: /apple ?tv/i, apps: ['3201807016597'] },
    { key: 'paramount', label: 'Paramount+', sa: 'paramount', tmdb: [531], name: /paramount/i, apps: [] },
    { key: 'raiplay', label: 'RaiPlay', tmdb: [222], name: /raiplay/i, apps: [] },
    { key: 'infinity', label: 'Mediaset Infinity', tmdb: [359, 110], name: /infinity/i, apps: [] },
    { key: 'timvision', label: 'TIMVISION', tmdb: [109], name: /timvision/i, apps: [] },
    { key: 'discovery', label: 'discovery+', tmdb: [524, 510], name: /discovery/i, apps: [] }
  ],
  cache: {},

  key: function () { return String(Store.get('tmdbKey', '') || '').trim(); },
  setKey: function (k) { Store.set('tmdbKey', String(k || '').trim()); this.clearCache(); },
  saKey: function () { return String(Store.get('saKey', '') || '').trim(); },
  setSaKey: function (k) { Store.set('saKey', String(k || '').trim()); this.clearCache(); },
  /* deep link sperimentale: se no, apre solo l'app */
  deepLink: function () { return Store.get('deepLink', true); },
  clearCache: function () {
    this.cache = {};
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('salotto.wp.') === 0) localStorage.removeItem(k);
      }
    } catch (e) {}
  },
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
  matchSa: function (svc) {
    return this.LIST.filter(function (s) { return s.sa === svc.id || s.name.test(svc.name || ''); })[0] || null;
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

  /* Streaming Availability: chiave "motn-key-…" = API diretta, altrimenti chiave RapidAPI. */
  sa: function (path, k) {
    k = k || this.saKey();
    if (!k) return Promise.reject(new Error('manca la chiave Streaming Availability'));
    var direct = k.indexOf('motn-key-') === 0;
    var url = (direct ? 'https://api.movieofthenight.com/v4' : 'https://streaming-availability.p.rapidapi.com') + path;
    var headers = direct ? { 'X-API-Key': k } :
      { 'X-RapidAPI-Key': k, 'X-RapidAPI-Host': 'streaming-availability.p.rapidapi.com' };
    return fetchJSON(url, { headers: headers }, 10000);
  },
  /* Controlla la chiave con un titolo qualsiasi (Matrix): consuma una richiesta. */
  checkSa: function (k) { return this.sa('/shows/tt0133093?country=' + this.REGION.toLowerCase(), k); },

  /* Servizi in abbonamento (o gratuiti) su cui c'è il titolo in Italia: [{ service, provider, link }].
   * link è il link web al titolo (solo con Streaming Availability). Solo i servizi scelti. */
  lookup: function (meta) {
    var self = this, id = imdbId(meta), src = this.saKey() ? 'sa' : this.key() ? 'tmdb' : null;
    if (!id || !src || !this.mine().length) return Promise.resolve([]);
    var ck = src + '.' + id;
    var mem = this.cache[ck] || Store.get('wp.' + ck, null);
    var done = mem && Date.now() - mem.at < this.TTL ? Promise.resolve(mem.r) :
      (src === 'sa' ? this.fetchSa(id) : this.fetch(id, meta.type)).then(function (r) {
        var c = { at: Date.now(), r: r };
        self.cache[ck] = c; Store.set('wp.' + ck, c);
        return r;
      });
    return done.then(function (list) {
      var out = [], seen = {};
      list.forEach(function (o) {
        var s = self.byKey(o.key);
        if (!s || seen[s.key] || !self.isMine(s.key)) return;
        seen[s.key] = true;
        out.push({ service: s, provider: o.name, link: o.link || null, videoLink: o.videoLink || null });
      });
      return out;
    }, function (e) { Log.info('dove si guarda', id, e.message); return []; });
  },
  /* Le due fonti restituiscono la stessa forma: [{ key, name, link?, videoLink? }] */
  fetchSa: function (imdb) {
    var self = this, region = this.REGION.toLowerCase();
    return this.sa('/shows/' + imdb + '?country=' + region).then(function (show) {
      var opts = (show.streamingOptions && show.streamingOptions[region]) || [];
      return opts.filter(function (o) { return o.type === 'subscription' || o.type === 'free'; }).map(function (o) {
        var s = self.matchSa(o.service || {});
        return s ? { key: s.key, name: (o.service || {}).name, link: o.link, videoLink: o.videoLink } : null;
      }).filter(function (o) { return o; });
    });
  },
  fetch: function (imdb, type) {
    var self = this;
    return this.tmdb('/find/' + imdb + '?external_source=imdb_id').then(function (f) {
      var hit = type === 'series' ? (f.tv_results || [])[0] : (f.movie_results || [])[0];
      hit = hit || (f.movie_results || [])[0] || (f.tv_results || [])[0];
      if (!hit) return [];
      var kind = (f.tv_results || [])[0] === hit ? 'tv' : 'movie';
      return self.tmdb('/' + kind + '/' + hit.id + '/watch/providers').then(function (w) {
        var r = (w.results && w.results[self.REGION]) || {};
        return [].concat(r.flatrate || [], r.free || [], r.ads || []).map(function (p) {
          var s = self.match(p);
          return s ? { key: s.key, name: p.provider_name } : null;
        }).filter(function (o) { return o; });
      });
    });
  },

  /* Dato del deep link per l'app del TV, ricavato dal link web (null se non lo so fare).
   * Formati presi da prove su TV Samsung: il launcher passa all'app un PAYLOAD {"values": …}. */
  deepValue: function (s, link) {
    var m;
    if (!link) return null;
    if (s.key === 'netflix') {
      m = link.match(/netflix\.com\/(?:[a-z-]+\/)?(?:title|watch)\/(\d+)/i);
      return m ? 'm=https://www.netflix.com/title/' + m[1] + '&source_type=4' : null;
    }
    if (s.key === 'prime') {
      m = link.match(/amzn1\.dv\.gti\.[\w-]+/) || link.match(/\/(?:detail|dp)\/([A-Z0-9]{10,})/i);
      return m ? (m[1] || m[0]) : null;
    }
    return null;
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
  /* Apre l'app del servizio; con found.link prova prima ad aprire direttamente il titolo.
   * Risolve con { appId, deep } (deep = true se il deep link è stato accettato). */
  open: function (s, found) {
    var self = this, value = found && this.deepLink() ? this.deepValue(s, found.videoLink || found.link) : null;
    return this.appFor(s).then(function (appId) {
      if (!appId) throw new Error(s.label + ' non è installata sul TV');
      if (!value) return self.launch(appId).then(function () { return { appId: appId, deep: false }; });
      return self.launchDeep(appId, value).then(function () { return { appId: appId, deep: true }; }, function (e) {
        Log.info('deep link rifiutato', s.label, e.message, '— apro solo l\'app');
        return self.launch(appId).then(function () { return { appId: appId, deep: false }; });
      });
    });
  },
  launch: function (appId) {
    return new Promise(function (resolve, reject) {
      Log.info('apro', appId);
      try {
        tizen.application.launch(appId, function () { resolve(); },
          function (e) { reject(new Error(e.message || e.name)); });
      } catch (e) { reject(e); }
    });
  },
  launchDeep: function (appId, value) {
    return new Promise(function (resolve, reject) {
      Log.info('apro col titolo', appId, value);
      try {
        var ctl = new tizen.ApplicationControl('http://samsung.com/appcontrol/operation/eden_resume', null, null, null,
          [new tizen.ApplicationControlData('PAYLOAD', [JSON.stringify({ values: value })])]);
        tizen.application.launchAppControl(ctl, appId, function () { resolve(); },
          function (e) { reject(new Error(e.message || e.name)); });
      } catch (e) { reject(e); }
    });
  }
};
