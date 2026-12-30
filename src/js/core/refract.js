/* Salotto — Refract (getrefract.app): accesso col codice, "visto" automatico, Up Next e Watchlist. */
'use strict';

/* ---------- Refract ----------
 * API pubblica: https://getrefract.app/developers
 * - Accesso "device code" (RFC 8628): il TV mostra un codice, lo approvi su getrefract.app/device.
 * - A fine visione (>= 90 %) segna l'episodio come visto.
 * - Gli episodi segnati a mano sul TV passano da una coda, uno alla volta: l'API non ha scritture multiple.
 * - Gli episodi già visti su Refract si leggono e prendono la spunta anche sul TV (vedi pull e importSeen).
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
  /* La persona di cui è l'account: Refract la riguarda solo quando è seduta. Chi era già collegato prima
   * delle persone è la prima; collegandosi con più persone va scelta, e fino ad allora non è nessuno. */
  person: function () { return Store.get('refract.person', People.FIRST); },
  setPerson: function (id) { Store.set('refract.person', id); },
  active: function () { return this.enabled() && People.seated(this.person()); },
  /* con un ospite sul divano non si segna e non si importa niente */
  marks: function () { return this.active() && !People.guest; },
  logout: function () {
    Store.del('refract.person');
    Vault.del('refract.tokens');
    Store.del('refract.tokens'); Store.del('refract.ids'); Store.del('refract.queue');
    Store.del('refract.seen'); Store.del('refract.error');
    this.cache = {}; this.pulled = 0;
  },

  /* ---- OAuth ---- */
  post: function (path, fields) {
    var body = Object.keys(fields).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(fields[k]);
    }).join('&');
    return fetch(this.BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body
    }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, body: j || {} }; },
        function () { return { status: r.status, body: {} }; });
    });
  },
  form: function (path, fields) { return withTimeout(this.post(path, fields), 15000, path); },
  /* Promette quando anche la copia sicura è scritta: a ogni rinnovo il refresh token vecchio smette di valere */
  saveTokens: function (j) {
    var old = this.tokens() || {}, t = {
      access: j.access_token,
      refresh: j.refresh_token || old.refresh || null,
      exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
      at: Math.max(Date.now(), (old.at || 0) + 1)   // cresce sempre: dice quale copia è la più recente
    };
    Store.set('refract.tokens', t);
    return Vault.set('refract.tokens', t);
  },
  /* Se localStorage è rimasto indietro (app chiusa prima che arrivasse sul disco) riprende i token dalla copia */
  restore: function () {
    var self = this;
    return Vault.get('refract.tokens').then(function (v) {
      var t = self.tokens();
      if (v && v.refresh && v.at > ((t && t.at) || 0)) Store.set('refract.tokens', v);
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
      device_code: deviceCode, client_id: this.clientId(), resource: this.BASE + '/v1'
    }).then(function (r) {
      if (r.status === 200 && r.body.access_token) {
        var l = People.list();
        self.setPerson(l.length > 1 ? '' : l[0].id);
        return self.saveTokens(r.body).then(function () { return 'ok'; });
      }
      var e = r.body.error;
      if (e === 'authorization_pending') return 'pending';
      if (e === 'slow_down') return 'slow_down';
      throw new Error(e === 'expired_token' ? 'codice scaduto' : e === 'access_denied' ? 'accesso rifiutato' : (r.body.error_description || e || ('HTTP ' + r.status)));
    });
  },
  /* Un rinnovo alla volta. Dopo 15 s chi aspetta rinuncia, ma la risposta in ritardo si salva lo stesso:
   * Refract ha già annullato il token vecchio. */
  refresh: function () {
    var self = this;
    if (!this.refreshing) {
      this.refreshing = this.restore().then(function () {
        var t = self.tokens();
        if (!t || !t.refresh) throw new Error('sessione Refract scaduta');
        if (t.access && Date.now() < t.exp) return null;   // la copia era più recente e vale ancora
        return self.post('/api/auth/oauth2/token', {
          grant_type: 'refresh_token', refresh_token: t.refresh, client_id: self.clientId(), resource: self.BASE + '/v1'
        }).then(function (r) {
          if ((self.tokens() || {}).refresh !== t.refresh) throw new Error('Refract scollegato durante il rinnovo');
          if (r.status === 200 && r.body.access_token) return self.saveTokens(r.body);
          if (r.body.error === 'invalid_grant') { self.logout(); toast('Refract scollegato: rifai l\'accesso dalle Impostazioni', 5000); }
          throw new Error('rinnovo token Refract: ' + (r.body.error || ('HTTP ' + r.status)));
        });
      }).then(function () { self.refreshing = null; }, function (e) { self.refreshing = null; throw e; });
    }
    return withTimeout(this.refreshing, 15000, 'rinnovo token Refract');
  },
  token: function () {
    var t = this.tokens();
    if (!t) return Promise.reject(new Error('Refract non collegato'));
    if (t.access && Date.now() < t.exp) return Promise.resolve(t.access);
    var self = this;
    return this.refresh().then(function () {
      var n = self.tokens();
      if (!n) throw new Error('Refract non collegato');
      return n.access;
    });
  },

  /* ---- API ---- */
  api: function (method, path, body, headers, retried) {
    var self = this, used;
    return this.token().then(function (tok) {
      used = tok;
      var h = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };
      if (body) h['Content-Type'] = 'application/json';
      Object.keys(headers || {}).forEach(function (k) { h[k] = headers[k]; });
      return withTimeout(fetch(self.BASE + '/v1' + path, {
        method: method, headers: h, body: body ? JSON.stringify(body) : undefined
      }), 15000, path);
    }).then(function (r) {
      if (r.status === 401 && !retried) {
        var t = self.tokens();
        if (t && t.access === used) { t.exp = 0; Store.set('refract.tokens', t); }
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
  /* Trova l'id Refract della serie e la posizione TMDB dell'episodio partendo dall'id IMDb di Stremio
   * (o da quello TMDB, che Refract ha sempre: alle serie appena uscite può mancare l'IMDb). Mai i film. */
  resolve: function (p) {
    var imdb = imdbId(p.meta), v = p.video, self = this;
    if (p.type !== 'series' || !v || v.season === undefined || v.episode === undefined) return Promise.reject(new Error('non è un episodio'));
    if (!imdb) return Promise.reject(new Error('nessun id IMDb'));
    var key = imdb + ':' + v.season + ':' + v.episode;
    var ids = Store.get('refract.ids', {});
    if (ids[key]) return Promise.resolve(ids[key]);
    var tmdb = p.meta.moviedb_id;
    function find(where, numbering) {
      var q = '?type=episode&season=' + v.season + '&number=' + v.episode + (numbering ? '&numbering=' + numbering : '');
      return self.api('GET', '/search/' + where + q).then(function (r) {
        var d = r && r.data && r.data[0];
        if (!d) { var e = new Error('episodio non trovato su Refract'); e.status = 404; throw e; }
        return { id: d.show.ids.refract, season: d.episode.season, number: d.episode.number };
      });
    }
    // Cinemeta numera le stagioni come TheTVDB; se l'episodio non c'è, provo l'ordine TMDB
    // (non se manca la rete: la seconda ricerca potrebbe riuscire e dare un altro episodio)
    var tries = [['imdb/' + imdb, 'tvdb'], ['imdb/' + imdb, '']];
    if (tmdb) tries.splice(1, 1, ['tmdb/' + tmdb, 'tvdb'], ['imdb/' + imdb, ''], ['tmdb/' + tmdb, '']);
    function attempt(i) {
      return find(tries[i][0], tries[i][1]).then(null, function (e) {
        if (!self.permanent(e) || i + 1 >= tries.length) throw e;
        return attempt(i + 1);
      });
    }
    return attempt(0).then(function (res) {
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
    return this.marks() && !!p && !!p.meta && p.type === 'series' && !!p.video;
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
   * La coda resta salvata: { "tt…:stagione:episodio": { on, at (secondi), t (id TMDB), n (tentativi andati male) } }.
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
    if (!this.marks() || meta.type !== 'series' || !imdbId(meta)) return;
    videos = videos.filter(function (v) { return v.season !== undefined && v.episode !== undefined; });
    if (!videos.length) return;
    videos.forEach(function (v) {
      var k = self.queueKey(meta, v);
      delete q[k];   // in fondo alla coda
      q[k] = { on: on, at: at, t: meta.moviedb_id || undefined };
    });
    Store.set('refract.queue', q);
    this.flush();
  },
  send: function (key, it) {
    var self = this, k = key.split(':');
    return this.resolve({ type: 'series', meta: { id: k[0], moviedb_id: it.t }, video: { season: +k[1], episode: +k[2] } }).then(function (r) {
      if (!it.on) return self.api('DELETE', self.path('history', r)).then(function () { self.forget(r); });
      return self.api('PUT', self.path('history', r), { watched_at: new Date(it.at * 1000).toISOString() }).then(function () {
        return self.api('DELETE', self.path('progress', r)).then(null, function () {});
      });
    });
  },
  /* L'ultimo invio andato male, da mostrare nelle Impostazioni: il TV non ha altro modo di dirlo */
  problem: function (e) {
    if (e) Store.set('refract.error', e.message); else Store.del('refract.error');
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
        self.problem(null);
        return pause();
      }, function (e) {
        Log.error('refract', key, e.message);
        self.problem(e);
        if (self.permanent(e)) { self.unqueue(key, it); lost++; return pause(); }
        if ((e.status === 429 || e.status === 409) && waits++ < 3) return wait(e.status === 409 ? 1500 : (e.retryAfter || 60) * 1000);
        if (e.status && e.status !== 403) {   // Refract risponde ma sbaglia: dopo tre volte lascio perdere questo episodio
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
        if (!run.quiet && self.connected()) toast(e.status === 403
          ? 'Refract non permette a Salotto di segnare: scollegalo e ricollegalo dalle Impostazioni'
          : 'Refract non risponde: le spunte restano sul TV. Riprovo al prossimo avvio', 6000);
      } else if (lost) {
        toast((lost === 1 ? 'Un episodio non è stato segnato' : lost + ' episodi non sono stati segnati') + ' su Refract: la spunta resta sul TV', 6000);
      } else if (ok) toast('✓  Refract aggiornato' + (ok > 1 ? ': ' + ok + ' episodi' : ''));
    });
  },

  /* ---- Episodi già visti su Refract ----
   * Copia sul TV, in numerazione TMDB: { cursor, shows: { <id Refract>: { i: imdb, t: tmdb, e: { "s:e": data } } } }.
   * La prima volta si legge tutto lo storico (solo episodi, mai i film), poi soltanto i cambiamenti. */
  pulled: 0,
  pull: function () {
    var self = this;
    if (!this.enabled()) return Promise.resolve();
    if (this.pulling) return this.pulling;
    if (Date.now() - this.pulled < 60000) return Promise.resolve();
    var data = Store.get('refract.seen', null), owner = (this.tokens() || {}).refresh;
    function put(ids, ep, watched) {
      var s = data.shows[ids.refract] = data.shows[ids.refract] || { e: {} };
      s.i = ids.imdb || s.i; s.t = ids.tmdb || s.t;
      s.e[ep.season + ':' + ep.number] = self.seconds(watched && watched.local);
    }
    function history(cursor) {
      return self.api('GET', '/history/episodes?limit=200' + (cursor ? '&cursor=' + cursor : '')).then(function (r) {
        r.data.forEach(function (w) { put(w.show.ids, w.episode, w.watched_at); });
        return r.has_more && r.next_cursor ? history(r.next_cursor) : null;
      });
    }
    function changes() {
      return self.api('GET', '/changes?limit=500&cursor=' + data.cursor).then(function (r) {
        r.data.forEach(function (c) {
          if (c.type !== 'episode_watch') return;
          if (c.action === 'delete') {
            var s = data.shows[c.show.refract];
            if (s) delete s.e[c.episode.season + ':' + c.episode.number];
          } else if (c.item) put(c.show, c.episode, c.item.watched_at);
        });
        data.cursor = r.next_cursor;
        return r.has_more ? changes() : null;
      });
    }
    function full() {
      data = { shows: {} };
      return self.api('GET', '/changes/head').then(function (r) {   // prima il segno, poi lo storico: non si perde nulla
        data.cursor = r.cursor;
        return history();
      }).then(changes);
    }
    this.pulling = (data ? changes().then(null, function (e) {
      if (e.status !== 410 && e.status !== 400) throw e;   // segno troppo vecchio: si rilegge tutto
      return full();
    }) : full()).then(function () {
      self.pulling = null;
      if (!owner || !self.connected()) return;   // scollegato nel frattempo
      self.pulled = Date.now();
      Store.set('refract.seen', data);
    }, function (e) { self.pulling = null; throw e; });
    return this.pulling;
  },
  /* "2026-10-27T21:40:00.000000+01:00" o "2026-10-27" in secondi; 1 = visto, ma non si sa quando */
  seconds: function (local) {
    return Math.floor(Date.parse(String(local || '').replace(/\.\d+/, '')) / 1000) || 1;
  },
  /* spunta appena tolta anche su Refract: non deve tornare dalla copia */
  forget: function (r) {
    var data = Store.get('refract.seen', null), s = data && data.shows[r.id];
    if (s) { delete s.e[r.season + ':' + r.number]; Store.set('refract.seen', data); }
  },
  /* Mette sul TV le spunte che la serie ha su Refract; non ne toglie mai. Promette quante ne ha messe.
   * Refract conta come TMDB, le schede come TheTVDB: di ogni stagione si chiedono il primo e l'ultimo episodio e,
   * se la distanza torna, quelli in mezzo si ricavano; se no si divide a metà. Gli speciali restano fuori:
   * lì i due ordini non si somigliano. */
  importSeen: function (meta) {
    var self = this, imdb = imdbId(meta), found = {}, tmdb = +meta.moviedb_id, before = this.queue(), person = this.person();
    if (!this.marks() || meta.type !== 'series' || !imdb) return Promise.resolve(0);
    function ask(v) {
      return self.resolve({ type: 'series', meta: meta, video: v }).then(null, function (e) {
        if (self.permanent(e)) return null;
        throw e;
      });
    }
    return this.pull().then(function () {
      var shows = (Store.get('refract.seen', null) || { shows: {} }).shows, seen = null;
      Object.keys(shows).forEach(function (id) {
        if (shows[id].i === imdb || (tmdb && shows[id].t === tmdb)) seen = shows[id].e;
      });
      if (!seen || !Object.keys(seen).length) return 0;
      function take(v, season, number) {
        var at = seen[season + ':' + number];
        if (at) found[v.id] = at;
      }
      function range(list) {
        var a = list[0], z = list[list.length - 1], mid = Math.ceil(list.length / 2);
        return ask(a).then(function (ra) {
          if (list.length === 1) { if (ra) take(a, ra.season, ra.number); return null; }
          return ask(z).then(function (rz) {
            if (ra && rz && ra.season === rz.season && rz.number - ra.number === z.episode - a.episode) {
              list.forEach(function (v) { take(v, ra.season, ra.number + v.episode - a.episode); });
              return null;
            }
            return range(list.slice(0, mid)).then(function () { return range(list.slice(mid)); });
          });
        });
      }
      var seasons = {};
      sortedVideos(meta).forEach(function (v) {
        if (v.season > 0 && v.episode !== undefined && !isFuture(v)) (seasons[v.season] = seasons[v.season] || []).push(v);
      });
      return Object.keys(seasons).reduce(function (chain, s) {
        // niente richieste per le stagioni già tutte segnate
        if (seasons[s].every(function (v) { return Seen.has(meta.id, v.id, [person]); })) return chain;
        return chain.then(function () { return range(seasons[s]); });
      }, Promise.resolve()).then(function () {
        var q = self.queue();   // una modifica fatta sul TV e ancora da mandare vale di più
        meta.videos.forEach(function (v) {
          var k = self.queueKey(meta, v);
          if (q[k] || before[k]) delete found[v.id];
        });
        return Seen.add(person, meta.id, found);
      });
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
