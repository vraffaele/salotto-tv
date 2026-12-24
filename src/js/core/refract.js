/* Salotto — Refract (getrefract.app): accesso col codice, "visto" automatico, Up Next e Watchlist. */
'use strict';

/* ---------- Refract ----------
 * API pubblica: https://getrefract.app/developers
 * - Accesso "device code" (RFC 8628): il TV mostra un codice, lo approvi su getrefract.app/device.
 * - A fine visione (>= 90 %) segna l'episodio come visto.
 * - Gli episodi segnati a mano sul TV passano da una coda, uno alla volta: l'API non ha scritture multiple.
 * - In pausa / all'uscita salva il punto di ripresa dell'episodio, così lo vedi anche sulle altre app.
 * - DEI FILM Refract non deve sapere nulla: per loro non parte nessuna richiesta, nemmeno per cercarne l'id.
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
    Store.del('refract.tokens'); Store.del('refract.ids'); Store.del('refract.queue');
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
      function fail(detail) {
        var e = new Error('Refract ' + r.status + ' ' + path + detail);
        e.status = r.status;
        e.retryAfter = +r.headers.get('Retry-After') || 0;
        throw e;
      }
      return r.json().then(function (j) {
        if (!r.ok) fail(': ' + ((j && (j.code || j.title)) || ''));
        return j;
      }, function () {
        if (!r.ok) fail('');
        return null;
      });
    });
  },

  /* errori che non cambiano riprovando: richiesta non valida, episodio sconosciuto o rifiutato */
  permanent: function (e) { return e.status === 400 || e.status === 404 || e.status === 422; },
  /* Trova l'id Refract della serie e la posizione TMDB dell'episodio partendo dall'id IMDb di Stremio. Mai i film. */
  resolve: function (p) {
    var imdb = imdbId(p.meta), v = p.video, self = this;
    if (p.type !== 'series' || !v || v.season === undefined || v.episode === undefined) return Promise.reject(new Error('non è un episodio'));
    if (!imdb) return Promise.reject(new Error('nessun id IMDb'));
    var key = imdb + ':' + v.season + ':' + v.episode;
    var ids = Store.get('refract.ids', {});
    if (ids[key]) return Promise.resolve(ids[key]);
    function find(numbering) {
      var q = '?type=episode&season=' + v.season + '&number=' + v.episode + (numbering ? '&numbering=' + numbering : '');
      return self.api('GET', '/search/imdb/' + imdb + q).then(function (r) {
        var d = r && r.data && r.data[0];
        if (!d) { var e = new Error('episodio non trovato su Refract'); e.status = 404; throw e; }
        return { id: d.show.ids.refract, season: d.episode.season, number: d.episode.number };
      });
    }
    // Cinemeta numera le stagioni come TheTVDB; se l'episodio non c'è, provo l'ordine TMDB
    // (non se manca la rete: la seconda ricerca potrebbe riuscire e dare un altro episodio)
    return find('tvdb').then(null, function (e) {
      if (!self.permanent(e)) throw e;
      return find('');
    }).then(function (res) {
      ids = Store.get('refract.ids', {});
      var keys = Object.keys(ids);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach(function (k) { delete ids[k]; });
      ids[key] = res;
      Store.set('refract.ids', ids);
      return res;
    });
  },
  path: function (kind, r) {
    return '/' + kind + '/episodes/' + r.id + '/' + r.season + '/' + r.number;
  },

  /* Solo le serie vengono scritte su Refract (i film restano su Letterboxd) */
  writable: function (p) {
    return this.enabled() && !!p && !!p.meta && p.type === 'series' && !!p.video;
  },

  /* Chiamata dal player: posizione in secondi, durata, 'playing' | 'paused' | 'stopped' */
  report: function (p, pos, dur, state) {
    if (!this.writable(p) || !dur) return;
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
    if (!this.writable(p) || p.refractDone) return;
    p.refractDone = true;   // una volta sola per riproduzione
    var self = this, now = new Date().toISOString();
    this.unqueue(this.queueKey(p.meta, p.video));   // vale questa visione, non una vecchia modifica a mano
    this.resolve(p).then(function (r) {
      return self.api('PUT', self.path('history', r), { watched_at: now }).then(function () {
        self.cache = {};
        toast('✓  Segnato come visto su Refract');
        return self.api('DELETE', self.path('progress', r)).then(null, function () {});
      });
    }).then(null, function (e) {
      p.refractDone = false;
      Log.error('refract visto', e.message);
    });
  },

  /* ---- Episodi segnati a mano ----
   * La coda resta salvata: { "tt…:stagione:episodio": { on, at (secondi), n (tentativi andati male) } }.
   * Limite di Refract: 120 richieste al minuto; ogni episodio ne usa di solito fino a 3. */
  PACE: 1600,
  queueKey: function (meta, v) { return imdbId(meta) + ':' + v.season + ':' + v.episode; },
  queue: function () { return Store.get('refract.queue', {}); },
  /* toglie dalla coda; con `at` solo se nel frattempo non è cambiata */
  unqueue: function (key, it) {
    var q = this.queue();
    if (!q[key] || (it && (q[key].at !== it.at || q[key].on !== it.on))) return;
    delete q[key];
    Store.set('refract.queue', q);
  },
  /* videos: episodi a cui è stata messa (on) o tolta la spunta sul TV */
  sync: function (meta, videos, on) {
    var self = this, q = this.queue(), at = Math.floor(Date.now() / 1000);
    if (!this.enabled() || meta.type !== 'series' || !imdbId(meta)) return;
    videos = videos.filter(function (v) { return v.season !== undefined && v.episode !== undefined; });
    if (!videos.length) return;
    videos.forEach(function (v) {
      var k = self.queueKey(meta, v);
      delete q[k];   // in fondo alla coda
      q[k] = { on: on, at: at };
    });
    Store.set('refract.queue', q);
    this.flush();
  },
  send: function (key, it) {
    var self = this, k = key.split(':');
    return this.resolve({ type: 'series', meta: { id: k[0] }, video: { season: +k[1], episode: +k[2] } }).then(function (r) {
      if (!it.on) return self.api('DELETE', self.path('history', r));
      return self.api('PUT', self.path('history', r), { watched_at: new Date(it.at * 1000).toISOString() }).then(function () {
        return self.api('DELETE', self.path('progress', r)).then(null, function () {});
      });
    });
  },
  /* Svuota la coda. quiet: all'avvio, senza avvisi se Refract non risponde */
  flush: function (quiet) {
    var self = this, ok = 0, lost = 0, waits = 0;
    if (this.flushing) { if (!quiet) this.flushing.quiet = false; return; }
    if (!this.enabled() || !Object.keys(this.queue()).length) return;
    var run = this.flushing = { quiet: !!quiet };
    function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
    function pause() { return Object.keys(self.queue()).length ? wait(self.PACE) : null; }
    function step() {
      var q = self.queue(), key = Object.keys(q)[0], it = q[key];
      if (!key || !self.enabled()) return null;
      return self.send(key, it).then(function () {
        self.unqueue(key, it); ok++; waits = 0;
        return pause();
      }, function (e) {
        Log.error('refract', key, e.message);
        if (self.permanent(e)) { self.unqueue(key, it); lost++; return pause(); }
        if ((e.status === 429 || e.status === 409) && waits++ < 3) return wait(e.status === 409 ? 1500 : (e.retryAfter || 60) * 1000);
        if (e.status) {   // Refract risponde ma sbaglia: dopo tre volte lascio perdere questo episodio
          q = self.queue();
          if (q[key]) { q[key].n = (q[key].n || 0) + 1; Store.set('refract.queue', q); }
          if (q[key] && q[key].n >= 3) self.unqueue(key);
        }
        throw e;
      }).then(step);
    }
    step().then(function () { return null; }, function (e) { return e; }).then(function (e) {
      self.flushing = null;
      if (ok) self.cache = {};
      if (e) {
        if (!run.quiet && self.connected()) toast('Refract non risponde: le spunte restano sul TV. Riprovo al prossimo avvio', 6000);
      } else if (lost) {
        toast((lost === 1 ? 'Un episodio non è stato segnato' : lost + ' episodi non sono stati segnati') + ' su Refract: la spunta resta sul TV', 6000);
      } else if (ok) toast('✓  Refract aggiornato' + (ok > 1 ? ': ' + ok + ' episodi' : ''));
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
            name: it.title || it.original_title || ''
          };
        });
      });
    });
  }
};
