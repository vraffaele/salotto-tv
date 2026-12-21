/* Salotto — Refract (getrefract.app): accesso col codice, "visto" automatico, Up Next e Watchlist. */
'use strict';

/* ---------- Refract ----------
 * API pubblica: https://getrefract.app/developers
 * - Accesso "device code" (RFC 8628): il TV mostra un codice, lo approvi su getrefract.app/device.
 * - A fine visione (>= 90 %) segna il film o l'episodio come visto.
 * - In pausa / all'uscita salva il punto di ripresa, così lo vedi anche sulle altre app.
 * - In Home: righe "Up Next" e "Watchlist" dal tuo profilo Refract.
 * Il client_id è pubblico (client senza segreto): si crea in Refract → Impostazioni → Access → Le tue app. */
var REFRACT_CLIENT_ID = 'KHCayyrPyjqlBbjzYUGqZIGGuwyghDOd';

var Refract = {
  BASE: 'https://getrefract.app',
  SCOPE: 'profile:read library:read history:read history:write offline_access',

  clientId: function () { return REFRACT_CLIENT_ID || Store.get('refract.clientId', ''); },
  setClientId: function (id) { Store.set('refract.clientId', String(id || '').trim()); },
  tokens: function () { return Store.get('refract.tokens', null); },
  connected: function () { return !!this.tokens(); },
  enabled: function () { return this.connected() && !!this.clientId(); },
  logout: function () {
    Store.del('refract.tokens'); Store.del('refract.ids');
    this.cache = {};
  },

  /* ---- OAuth ---- */
  form: function (path, fields) {
    var body = Object.keys(fields).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(fields[k]);
    }).join('&');
    return withTimeout(fetch(this.BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body
    }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, body: j || {} }; },
        function () { return { status: r.status, body: {} }; });
    }), 15000, path);
  },
  saveTokens: function (j) {
    var old = this.tokens() || {};
    Store.set('refract.tokens', {
      access: j.access_token,
      refresh: j.refresh_token || old.refresh || null,
      exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000
    });
  },
  /* 1) chiede un codice: { device_code, user_code, verification_uri, verification_uri_complete, interval, expires_in } */
  deviceStart: function () {
    var id = this.clientId();
    if (!id) return Promise.reject(new Error('manca il client_id dell\'app Refract'));
    return this.form('/api/auth/device/code', {
      client_id: id, scope: this.SCOPE, resource: this.BASE + '/v1'
    }).then(function (r) {
      if (r.status !== 200 || !r.body.device_code) {
        throw new Error(r.body.error_description || r.body.error || ('HTTP ' + r.status));
      }
      return r.body;
    });
  },
  /* 2) da interrogare ogni `interval` secondi: 'ok', 'pending', 'slow_down', oppure errore */
  devicePoll: function (deviceCode) {
    var self = this;
    return this.form('/api/auth/oauth2/token', {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: deviceCode, client_id: this.clientId()
    }).then(function (r) {
      if (r.status === 200 && r.body.access_token) { self.saveTokens(r.body); return 'ok'; }
      var e = r.body.error;
      if (e === 'authorization_pending') return 'pending';
      if (e === 'slow_down') return 'slow_down';
      throw new Error(e === 'expired_token' ? 'codice scaduto' : e === 'access_denied' ? 'accesso rifiutato' : (r.body.error_description || e || ('HTTP ' + r.status)));
    });
  },
  refresh: function () {
    var self = this, t = this.tokens();
    if (!t || !t.refresh) return Promise.reject(new Error('sessione Refract scaduta'));
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.form('/api/auth/oauth2/token', {
      grant_type: 'refresh_token', refresh_token: t.refresh, client_id: this.clientId()
    }).then(function (r) {
      self.refreshing = null;
      if (r.status === 200 && r.body.access_token) { self.saveTokens(r.body); return; }
      if (r.body.error === 'invalid_grant') { self.logout(); toast('Refract scollegato: rifai l\'accesso dalle Impostazioni', 5000); }
      throw new Error('rinnovo token Refract: ' + (r.body.error || ('HTTP ' + r.status)));
    }, function (e) { self.refreshing = null; throw e; });
    return this.refreshing;
  },
  token: function () {
    var t = this.tokens();
    if (!t) return Promise.reject(new Error('Refract non collegato'));
    if (t.access && Date.now() < t.exp) return Promise.resolve(t.access);
    var self = this;
    return this.refresh().then(function () { return self.tokens().access; });
  },

  /* ---- API ---- */
  api: function (method, path, body, headers, retried) {
    var self = this;
    return this.token().then(function (tok) {
      var h = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };
      if (body) h['Content-Type'] = 'application/json';
      Object.keys(headers || {}).forEach(function (k) { h[k] = headers[k]; });
      return withTimeout(fetch(self.BASE + '/v1' + path, {
        method: method, headers: h, body: body ? JSON.stringify(body) : undefined
      }), 15000, path);
    }).then(function (r) {
      if (r.status === 401 && !retried) {
        var t = self.tokens();
        if (t) { t.exp = 0; Store.set('refract.tokens', t); }
        return self.api(method, path, body, headers, true);
      }
      if (r.status === 204) return null;
      return r.json().then(function (j) {
        if (!r.ok) throw new Error('Refract ' + r.status + ' ' + path + ': ' + ((j && (j.code || j.title)) || ''));
        return j;
      }, function () {
        if (!r.ok) throw new Error('Refract ' + r.status + ' ' + path);
        return null;
      });
    });
  },

  /* Trova l'id Refract di un titolo (e la posizione TMDB di un episodio) partendo dall'id IMDb di Stremio */
  resolve: function (p) {
    var imdb = imdbId(p.meta), v = p.video, self = this;
    if (!imdb) return Promise.reject(new Error('nessun id IMDb'));
    var ep = v && v.season !== undefined && v.episode !== undefined;
    var key = imdb + (ep ? ':' + v.season + ':' + v.episode : '');
    var ids = Store.get('refract.ids', {});
    if (ids[key]) return Promise.resolve(ids[key]);
    function find(numbering) {
      var q = ep ? '?type=episode&season=' + v.season + '&number=' + v.episode + (numbering ? '&numbering=' + numbering : '')
        : '?type=' + (p.type === 'series' ? 'show' : 'movie');
      return self.api('GET', '/search/imdb/' + imdb + q).then(function (r) {
        var d = r && r.data && r.data[0];
        if (!d) throw new Error('titolo non trovato su Refract');
        return ep ? { id: d.show.ids.refract, season: d.episode.season, number: d.episode.number } : { id: d.ids.refract };
      });
    }
    // Cinemeta numera le stagioni come TheTVDB; se non torna, provo l'ordine TMDB
    var lookup = ep ? find('tvdb').then(null, function () { return find(''); }) : find('');
    return lookup.then(function (res) {
      ids = Store.get('refract.ids', {});
      var keys = Object.keys(ids);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach(function (k) { delete ids[k]; });
      ids[key] = res;
      Store.set('refract.ids', ids);
      return res;
    });
  },
  path: function (kind, r) {
    return r.season !== undefined ? '/' + kind + '/episodes/' + r.id + '/' + r.season + '/' + r.number : '/' + kind + '/movies/' + r.id;
  },
  uuid: function () {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var n = Math.random() * 16 | 0;
      return (c === 'x' ? n : (n & 3 | 8)).toString(16);
    });
  },

  /* Chiamata dal player: posizione in secondi, durata, 'playing' | 'paused' | 'stopped' */
  report: function (p, pos, dur, state) {
    if (!this.enabled() || !p || !p.meta || !dur) return;
    var self = this, ratio = pos / dur;
    if (ratio >= 0.9) { this.markWatched(p); return; }
    if (pos < 60) return;
    this.resolve(p).then(function (r) {
      return self.api('PUT', self.path('progress', r), {
        position_seconds: Math.floor(pos), duration_seconds: Math.floor(dur), state: state
      });
    }).then(null, function (e) { Log.error('refract posizione', e.message); });
  },
  markWatched: function (p) {
    if (!this.enabled() || !p || !p.meta || p.refractDone) return;
    p.refractDone = true;   // una volta sola per riproduzione
    var self = this, now = new Date().toISOString();
    this.resolve(p).then(function (r) {
      var done = r.season !== undefined
        ? self.api('PUT', self.path('history', r), { watched_at: now })
        : self.api('POST', '/history/movies', { movie_id: r.id, watched_at: now }, { 'Idempotency-Key': '"' + self.uuid() + '"' });
      return done.then(function () {
        self.cache = {};
        toast('✓  Segnato come visto su Refract');
        return self.api('DELETE', self.path('progress', r)).then(null, function () {});
      });
    }).then(null, function (e) {
      p.refractDone = false;
      Log.error('refract visto', e.message);
    });
  },

  /* ---- Righe della Home ---- */
  cache: {},
  cached: function (k, fn) {
    var c = this.cache[k];
    if (c && Date.now() - c.at < 3 * 60 * 1000) return c.p;
    var self = this, pr = fn().then(null, function (e) { delete self.cache[k]; throw e; });
    this.cache[k] = { at: Date.now(), p: pr };
    return pr;
  },
  upNext: function () {
    var self = this;
    return this.cached('upnext', function () {
      return self.api('GET', '/up-next?limit=30').then(function (r) {
        return ((r && r.data) || []).filter(function (it) {
          return it.show && it.show.ids && it.show.ids.imdb && it.next_episode && it.next_episode.aired !== false;
        }).map(function (it) {
          var e = it.next_episode;
          return {
            id: it.show.ids.imdb, type: 'series', name: it.show.title || it.show.original_title || '',
            label: 'S' + pad2(e.season) + 'E' + pad2(e.number), episodeName: e.name || '',
            remaining: it.remaining_episodes
          };
        });
      });
    });
  },
  watchlist: function () {
    var self = this;
    return this.cached('watchlist', function () {
      return self.api('GET', '/watchlist?limit=40').then(function (r) {
        return ((r && r.data) || []).filter(function (it) { return it.ids && it.ids.imdb; }).map(function (it) {
          return {
            id: it.ids.imdb, type: it.type === 'show' ? 'series' : 'movie',
            name: it.title || it.original_title || '', year: it.year
          };
        });
      });
    });
  }
};
