/* Salotto — "Stasera cosa guardo?": dal tempo a disposizione e dal genere a tre proposte.
 *
 * I titoli vengono da TMDB (/discover, regione Italia) con la chiave dell'utente, prima quelli
 * inclusi nei servizi scelti in Impostazioni → Abbonamenti; se non bastano si completa con altri,
 * segnalandolo. Quello che è già stato visto o iniziato su Salotto, segnato "già visto" o proposto
 * di recente non torna. Tutto resta sul TV: qui non si scrive mai nulla su Refract. */
'use strict';

var Tonight = {
  IMG: 'https://image.tmdb.org/t/p/',
  COUNT: 3,

  /* min/max: durata in minuti (di un episodio per le serie). end: minuti con cui calcolare "finisci entro". */
  TIMES: [
    { key: 'ep', type: 'series', big: '1 ora', label: 'Un episodio', min: 15, max: 60, end: 60 },
    { key: 'short', type: 'movie', big: '1 ora e mezza', label: 'Un film breve', min: 60, max: 100, end: 100 },
    { key: 'mid', type: 'movie', big: '2 ore', label: 'Un film', min: 85, max: 125, end: 125 },
    { key: 'long', type: 'movie', big: 'Senza fretta', label: 'Un film lungo', min: 120, max: 260, end: 0 }
  ],

  /* id dei generi TMDB, diversi tra film e serie; dove manca, il genere non si propone. */
  GENRES: [
    { key: 'any', label: 'Sorprendimi', color: '#ff4655', movie: [], series: [] },
    { key: 'comedy', label: 'Commedia', color: '#f59f00', movie: [35], series: [35] },
    { key: 'action', label: 'Azione', color: '#e8590c', movie: [28, 12], series: [10759] },
    { key: 'thriller', label: 'Thriller', color: '#1c7ed6', movie: [53, 80], series: [80, 9648] },
    { key: 'scifi', label: 'Fantascienza', color: '#7048e8', movie: [878, 14], series: [10765] },
    { key: 'drama', label: 'Dramma', color: '#0c8599', movie: [18], series: [18] },
    { key: 'romance', label: 'Romantico', color: '#d6336c', movie: [10749] },
    { key: 'horror', label: 'Horror', color: '#a61e4d', movie: [27] },
    { key: 'family', label: 'Animazione', color: '#2f9e44', movie: [16], series: [16] },
    { key: 'docu', label: 'Documentario', color: '#5c7080', movie: [99], series: [99] }
  ],
  /* con "Sorprendimi" niente documentari, programmi per bambini, notizie, reality, soap e talk show */
  SKIP: [99, 10762, 10763, 10764, 10766, 10767],

  genresFor: function (time) { return this.GENRES.filter(function (g) { return g[time.type]; }); },
  /* ultime risposte, per ritrovarle già a fuoco */
  last: function () { return Store.get('tonight.last', {}); },
  remember: function (time, genre) { Store.set('tonight.last', { time: time.key, genre: genre.key }); },

  /* ---------- titoli da non proporre ---------- */
  /* "già visto" vale per tutti i presenti; si esclude quello che ha già visto almeno uno */
  dismissedBy: function (person) { return Store.get(People.key('tonight.dismissed', person), []); },
  dismissed: function () {
    var self = this;
    return People.present().reduce(function (l, p) { return l.concat(self.dismissedBy(p)); }, []);
  },
  dismiss: function (it) {
    var self = this;
    People.present().forEach(function (p) {
      var l = self.dismissedBy(p);
      if (l.indexOf(it.key) < 0) l.push(it.key);
      Store.set(People.key('tonight.dismissed', p), l.slice(-1000));
    });
  },
  recent: function () { return Store.get('tonight.recent', []); },
  markShown: function (items) {
    var keys = items.map(function (it) { return it.key; });
    var old = this.recent().filter(function (k) { return keys.indexOf(k) < 0; });
    Store.set('tonight.recent', old.concat(keys).slice(-60));
  },
  /* id IMDb iniziati da questo gruppo, o visti da almeno uno dei presenti (qui, su Stremio o segnati a mano) */
  watched: function () {
    var all = Progress.all(), out = {};
    Object.keys(all).forEach(function (k) { out[all[k].metaId] = true; });
    Seen.titles().forEach(function (id) { out[id] = true; });
    Library.started().forEach(function (id) { out[id] = true; });
    return out;
  },

  /* ---------- ricerca ---------- */
  providerIds: function () {
    var ids = [];
    Services.mine().forEach(function (k) {
      var s = Services.byKey(k);
      if (s) ids = ids.concat(s.tmdb);
    });
    return ids;
  },
  /* percorso /discover; mine: solo i servizi scelti */
  path: function (time, genre, mine, page) {
    var movie = time.type === 'movie', ids = genre[time.type], q = {
      language: 'it-IT', include_adult: 'false', sort_by: 'popularity.desc', page: page,
      'vote_average.gte': 6.3,
      'vote_count.gte': genre.key === 'docu' ? 30 : movie ? 300 : 100,
      'with_runtime.gte': time.min, 'with_runtime.lte': time.max
    };
    if (ids.length) q.with_genres = ids.join('|');
    if (mine) {
      q.watch_region = Services.REGION;
      q.with_watch_providers = this.providerIds().join('|');
      q.with_watch_monetization_types = 'flatrate|free|ads';
    }
    return '/discover/' + (movie ? 'movie' : 'tv') + '?' + Object.keys(q).map(function (k) {
      return k + '=' + encodeURIComponent(q[k]);
    }).join('&');
  },
  shuffle: function (a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  },
  /* prima pagina più un'altra a caso tra le prime sei: titoli noti, ma non sempre gli stessi */
  pool: function (time, genre, mine) {
    var self = this;
    return Services.tmdb(this.path(time, genre, mine, 1)).then(function (r) {
      var first = r.results || [], pages = Math.min(6, r.total_pages || 1);
      if (pages < 2) return first;
      return Services.tmdb(self.path(time, genre, mine, 2 + Math.floor(Math.random() * (pages - 1)))).then(function (r2) {
        return first.concat(r2.results || []);
      }, function () { return first; });
    }).then(function (list) {
      var seen = {}, dismissed = self.dismissed();
      list = list.filter(function (m) {
        var k = time.type + ':' + m.id;
        if (seen[k] || dismissed.indexOf(k) >= 0 || !m.backdrop_path) return false;
        seen[k] = true;
        return genre.key !== 'any' || !(m.genre_ids || []).some(function (g) { return self.SKIP.indexOf(g) >= 0; });
      }).map(function (m) { return { id: m.id, key: time.type + ':' + m.id }; });
      // quelli proposti di recente solo se non c'è altro
      var recent = self.recent();
      function isRecent(m) { return recent.indexOf(m.key) >= 0; }
      return self.shuffle(list.filter(function (m) { return !isRecent(m); })).concat(self.shuffle(list.filter(isRecent)));
    });
  },

  /* servizi scelti dall'utente che includono il titolo (abbonamento, gratis o con pubblicità) */
  included: function (d) {
    var r = (((d['watch/providers'] || {}).results) || {})[Services.REGION] || {}, out = [];
    [].concat(r.flatrate || [], r.free || [], r.ads || []).forEach(function (p) {
      var s = Services.match(p);
      if (s && Services.isMine(s.key) && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  },
  /* da scheda TMDB a proposta; null se manca l'id IMDb, che serve alla scheda di Salotto */
  toItem: function (d, type) {
    var movie = type === 'movie', imdb = d.imdb_id || (d.external_ids || {}).imdb_id;
    if (!/^tt\d+/.test(imdb || '')) return null;
    var name = d.title || d.name, orig = d.original_title || d.original_name;
    var logo = ((d.images || {}).logos || []).filter(function (l) { return l.iso_639_1 === 'it' && /\.png$/i.test(l.file_path); })[0];
    var min = movie ? d.runtime : ((d.episode_run_time || [])[0] || (d.last_episode_to_air || {}).runtime);
    return {
      key: type + ':' + d.id, id: imdb, type: type, name: name,
      description: d.overview || '',
      year: String((movie ? d.release_date : d.first_air_date) || '').slice(0, 4),
      minutes: min || 0,
      seasons: movie ? 0 : d.number_of_seasons || 0,
      vote: d.vote_average ? d.vote_average.toFixed(1).replace('.', ',') : '',
      genres: (d.genres || []).map(function (g) { return g.name; }),
      services: this.included(d),
      poster: d.poster_path ? this.IMG + 'w342' + d.poster_path : '',
      background: d.backdrop_path ? this.IMG + 'w1280' + d.backdrop_path : '',
      thumb: d.backdrop_path ? this.IMG + 'w780' + d.backdrop_path : '',
      // il logo di MetaHub ha il titolo originale: va bene solo se è lo stesso in Italia
      logo: logo ? this.IMG + 'w500' + logo.file_path : name === orig ? artFor({ id: imdb }).logo : ''
    };
  },
  details: function (id, type) {
    var self = this;
    return Services.tmdb('/' + (type === 'movie' ? 'movie' : 'tv') + '/' + id +
      '?language=it-IT&include_image_language=it&append_to_response=' + encodeURIComponent('external_ids,images,watch/providers'))
      .then(function (d) { return self.toItem(d, type); });
  },
  /* i primi `need` titoli buoni della lista, chiedendo le schede poche alla volta */
  take: function (list, need, ok, type) {
    var self = this, out = [], tries = 0, lastError = null;
    function next() {
      if (out.length >= need || !list.length || tries++ >= 5) {
        if (!out.length && lastError) return Promise.reject(lastError);
        return Promise.resolve(out);
      }
      return Promise.all(list.splice(0, need - out.length).map(function (m) {
        return self.details(m.id, type).then(null, function (e) { lastError = e; return null; });
      })).then(function (items) {
        items.forEach(function (it) { if (it && ok(it)) out.push(it); });
        return next();
      });
    }
    return next();
  },

  /* Proposte per le risposte date: { items }. avoid: proposte ancora a schermo, da non ripetere. */
  pick: function (time, genre, need, avoid) {
    var self = this, watched = this.watched(), taken = {}, wantMine = this.providerIds().length > 0;
    (avoid || []).forEach(function (it) { taken[it.key] = true; });
    function round(mine, n) {
      return self.pool(time, genre, mine).then(function (list) {
        return self.take(list.filter(function (m) { return !taken[m.key]; }), n, function (it) {
          if (watched[it.id] || taken[it.key] || (mine && !it.services.length)) return false;
          taken[it.key] = true;
          return true;
        }, time.type);
      });
    }
    return round(wantMine, need).then(function (items) {
      if (!wantMine || items.length >= need) return items;
      return round(false, need - items.length).then(function (more) { return items.concat(more); }, function (e) {
        if (!items.length) throw e;
        return items;
      });
    }).then(function (items) {
      self.markShown(items);
      return items;
    });
  }
};
