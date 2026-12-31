/* Salotto — saga e titoli simili di un film o di una serie, da TMDB con la chiave dell'utente.
 *
 * Un titolo TMDB è { key, id, type, name, year, poster, soon, preview }: key è "movie:123" o "series:123".
 * Le schede di Salotto e i visti usano gli id IMDb. Per aprire una locandina il suo si chiede quando serve (imdb);
 * per riconoscere i visti si fa il contrario: si cerca l'id TMDB dei soli titoli visti, una volta sola (learn).
 * Le coppie note restano sul TV in "tmdbIds": { <id IMDb>: <key>, "" se TMDB non lo conosce }. */
'use strict';

var Related = {
  MAX: 20,
  LEARN: 200,    // titoli visti da cercare al massimo ogni volta: gli altri alla prossima scheda
  learning: null,

  /* ---------- righe ---------- */
  /* Promette { key, saga, similar }. saga: { name, items } o null. Senza chiave, o se TMDB non conosce il titolo, è null */
  load: function (meta) {
    var self = this;
    if (!Services.key()) return Promise.resolve(null);
    return this.find(meta).then(function (key) {
      if (!key) return null;
      var movie = self.typeOf(key) === 'movie';
      return Services.tmdb(self.path(key) + '?language=it-IT&append_to_response=recommendations,similar').then(function (d) {
        var c = movie && d.belongs_to_collection;
        // se la saga non arriva restano comunque i titoli simili
        return (c ? Services.tmdb('/collection/' + c.id + '?language=it-IT').then(null, function (e) {
          Log.info('saga', c.id, e.message); return null;
        }) : Promise.resolve(null)).then(function (col) {
          var saga = self.saga(col);
          return { key: key, saga: saga, similar: self.similar(d, key, saga) };
        });
      });
    });
  },
  typeOf: function (key) { return key.split(':')[0]; },
  path: function (key) { return (this.typeOf(key) === 'movie' ? '/movie/' : '/tv/') + key.split(':')[1]; },

  saga: function (col) {
    var self = this, items = ((col && col.parts) || []).map(function (m) { return self.item(m, 'movie'); });
    if (items.length < 2) return null;
    // in ordine di uscita, quelli senza data in fondo
    items.sort(function (a, b) { return (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0; });
    return { name: this.sagaName(col.name), items: items };
  },
  /* "Il Signore degli Anelli - Collezione" → "Il Signore degli Anelli" */
  sagaName: function (name) {
    var word = '(?:la |the )?(?:collezione|collection|saga)';
    return String(name || '')
      .replace(new RegExp('^' + word + '(?: di)?[\\s:–-]+', 'i'), '')
      .replace(new RegExp('\\s*[-–:(]?\\s*' + word + '\\)?\\s*$', 'i'), '').trim();
  },
  /* prima i consigliati, poi quelli con generi e parole chiave in comune */
  similar: function (d, key, saga) {
    var self = this, skip = {}, type = this.typeOf(key);
    skip[key] = true;
    if (saga) saga.items.forEach(function (it) { skip[it.key] = true; });
    return ((d.recommendations || {}).results || []).concat((d.similar || {}).results || []).filter(function (m) {
      return m.poster_path && !m.adult;
    }).map(function (m) {
      return self.item(m, m.media_type === 'movie' ? 'movie' : m.media_type === 'tv' ? 'series' : type);
    }).filter(function (it) {
      if (skip[it.key]) return false;
      return (skip[it.key] = true);
    }).slice(0, this.MAX);
  },
  item: function (m, type) {
    var date = m.release_date || m.first_air_date || '', name = m.title || m.name || '', year = date.slice(0, 4);
    var poster = m.poster_path ? Tonight.IMG + 'w342' + m.poster_path : '';
    return {
      key: type + ':' + m.id, id: m.id, type: type, name: name, date: date, year: year, poster: poster,
      soon: !date || new Date(date).getTime() > Date.now(),
      preview: {
        type: type, name: name, year: year, description: m.overview || '', poster: poster,
        background: m.backdrop_path ? Tonight.IMG + 'w1280' + m.backdrop_path : ''
      }
    };
  },

  /* ---------- id TMDB e IMDb ---------- */
  ids: function () { return Store.get('tmdbIds', {}); },
  remember: function (pairs) {
    var ids = this.ids();
    Object.keys(pairs).forEach(function (id) { ids[id] = pairs[id]; });
    Store.set('tmdbIds', ids);
  },
  /* la key di un titolo di Salotto, "" se TMDB non lo conosce */
  find: function (meta) {
    var self = this, id = imdbId(meta), tmdb = /^tmdb:(\d+)/.exec(meta.id || ''), known;
    if (!id) return Promise.resolve(tmdb ? (meta.type === 'movie' ? 'movie:' : 'series:') + tmdb[1] : '');
    known = this.ids()[id];
    if (known) return Promise.resolve(known);
    return this.ask(id, meta.type).then(function (key) {
      var pair = {};
      pair[id] = key;
      if (key) self.remember(pair);
      return key;
    });
  },
  ask: function (id, type) {
    return Services.tmdb('/find/' + id + '?external_source=imdb_id').then(function (f) {
      var movie = (f.movie_results || [])[0], tv = (f.tv_results || [])[0];
      if (tv && (type === 'series' || !movie)) return 'series:' + tv.id;
      return movie ? 'movie:' + movie.id : '';
    });
  },
  /* l'id IMDb di un titolo TMDB, null se non ce l'ha */
  imdb: function (it) {
    var self = this, ids = this.ids(), known = Object.keys(ids).filter(function (id) { return ids[id] === it.key; })[0];
    if (known) return Promise.resolve(known);
    return Services.tmdb(this.path(it.key) + '/external_ids').then(function (r) {
      var pair = {};
      if (!/^tt\d+$/.test(r.imdb_id || '')) return null;
      pair[r.imdb_id] = it.key;
      self.remember(pair);
      return r.imdb_id;
    });
  },

  /* ---------- visti da chi è seduto ---------- */
  /* { <id IMDb>: [id delle persone che l'hanno visto, anche solo in parte] } */
  watched: function () {
    var all = Seen.all(), out = {};
    function add(id, person) {
      var l = out[id] = out[id] || [];
      if (l.indexOf(person) < 0) l.push(person);
    }
    People.present().forEach(function (p) { Object.keys(all[p] || {}).forEach(function (id) { add(id, p); }); });
    // su Stremio: i film finiti e le serie iniziate, della persona dell'account
    Library.watched().forEach(function (it) {
      if (it.type === 'movie' ? it.seen : it.offset || it.seen) add(it.id, Library.owner());
    });
    return out;
  },
  /* I segni per le locandine: { <key>: { all, who } }. all: l'hanno visto tutti i presenti */
  marks: function () {
    var ids = this.ids(), seen = this.watched(), count = People.present().length, out = {};
    Object.keys(seen).forEach(function (id) {
      if (ids[id]) out[ids[id]] = { all: seen[id].length >= count, who: seen[id] };
    });
    return out;
  },
  /* Cerca gli id TMDB dei titoli visti che ancora mancano, pochi alla volta. onMore: ne è arrivato qualcuno */
  learn: function (onMore) {
    var self = this, ids = this.ids();
    if (this.learning) return this.learning.then(onMore);
    var left = Object.keys(this.watched()).filter(function (id) { return /^tt\d+$/.test(id) && ids[id] === undefined; }).slice(0, this.LEARN);
    function next() {
      var some = left.splice(0, 4), pairs = {};
      if (!some.length) return Promise.resolve();
      return Promise.all(some.map(function (id) {
        return self.ask(id).then(function (key) { pairs[id] = key; });
      })).then(function () {
        self.remember(pairs);
        onMore();
        return next();
      });
    }
    function done() { self.learning = null; }
    this.learning = next().then(done, function (e) { Log.info('id TMDB dei visti', e.message); done(); });
    return this.learning;
  }
};
