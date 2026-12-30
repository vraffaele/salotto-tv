/* Salotto — libreria e punti di visione dell'account Stremio, in sola lettura. */
'use strict';

/* Formato dal client ufficiale (stremio-core, types/library/library_item.rs): tempi in millisecondi,
 * state.video_id è l'episodio a cui si è arrivati, timeOffset 1 vuol dire "il prossimo da vedere".
 * Qui si usa solo datastoreGet: sull'account non si scrive mai.
 * L'account è uno per TV: i titoli salvati li vedono tutti, i punti di visione solo quando è seduta la persona
 * a cui appartiene (owner), da sola o con altri.
 * Le voci restano fuori da Progress, che tiene i punti di questo TV; chi legge prende il più recente dei due. */
var Library = {
  MAX: 1000,
  FRESH: 5 * 60000,
  data: null, at: 0, pulling: null, error: '',

  items: function () {
    if (!this.data) this.data = Store.get('library', []);
    return this.data;
  },
  /* di chi è l'account: la prima persona, finché non si sceglie nelle Impostazioni */
  owner: function () { return Store.get('stremio.person', '') || People.list()[0].id; },
  setOwner: function (id) { Store.set('stremio.person', id); },
  /* le voci di cui valgono i punti di visione, per chi è seduto adesso */
  watched: function () { return People.seated(this.owner()) ? this.items() : []; },
  loaded: function () { return this.at > 0 || Store.get('library', null) !== null; },
  clear: function () {
    this.data = null; this.at = 0; this.pulling = null; this.error = '';
    Store.raw(function () { Store.del('library'); Store.del('library.hidden'); Store.del('stremio.person'); });
  },

  /* Della voce di Stremio si tiene solo quello che serve; null se non serve affatto */
  compact: function (it) {
    var s = (it && it.state) || {}, type = it && it.type, live = it && it.behaviorHints && it.behaviorHints.isLive;
    if (!it || !it._id || !type || type === 'other' || type === 'tv' || live) return null;
    var saved = !it.removed && !it.temp, offset = !it.removed || it.temp ? s.timeOffset || 0 : 0, seen = s.timesWatched > 0;
    if (!saved && !offset && !(seen && type === 'movie')) return null;
    return {
      id: it._id, type: type, name: it.name || '', poster: it.poster || '', saved: saved, seen: seen,
      video: s.video_id || '', offset: offset, duration: s.duration || 0,
      updated: Date.parse(s.lastWatched) || Date.parse(it._mtime) || 0
    };
  },
  /* Riprende la libreria; promette true se è cambiata qualcosa */
  pull: function () {
    var self = this, key = Store.get('authKey', null);
    if (!key) return Promise.resolve(false);
    if (this.pulling) return this.pulling;
    var job = this.pulling = postJSON(Account.API + 'datastoreGet', { authKey: key, collection: 'libraryItem', ids: [], all: true }).then(function (r) {
      if (self.pulling !== job) return false;   // nel frattempo si è usciti o cambiato account
      if (!r || r.error || !Array.isArray(r.result)) throw new Error((r && r.error && r.error.message) || 'risposta non valida');
      var list = r.result.map(self.compact).filter(Boolean).sort(function (a, b) { return b.updated - a.updated; }).slice(0, self.MAX);
      var changed = !self.loaded() || JSON.stringify(list) !== JSON.stringify(self.items());
      self.data = list; self.at = Date.now(); self.pulling = null; self.error = '';
      if (changed) Store.set('library', list);
      return changed;
    }).then(null, function (e) {
      if (self.pulling === job) { self.pulling = null; self.error = e.message; }
      throw e;
    });
    return job;
  },
  refresh: function () {
    return Date.now() - this.at < this.FRESH ? Promise.resolve(false) : this.pull();
  },

  /* I titoli salvati, dal più recente. section: 'all' | 'movie' | 'series' */
  saved: function (section) {
    return this.items().filter(function (it) { return it.saved && (section === 'all' || it.type === section); });
  },

  /* Il punto di visione, con la stessa forma delle voci di Progress; null se non dice niente.
   * local: visti della persona e titoli tolti di questo TV, letti una volta sola (le voci possono essere centinaia) */
  local: function () { return { seen: Seen.of(this.owner()), hidden: Store.get('library.hidden', {}) }; },
  entry: function (it, local) {
    var time = Math.floor(it.offset / 1000), ep = it.video.match(/:(\d+):(\d+)$/), isSeries = it.type !== 'movie';
    if (time < 10) time = 0;
    var ended = !isSeries && !it.offset && it.seen;
    if (!ended && (!it.offset || (isSeries ? !it.video || it.video === it.id : !time))) return null;
    var video = it.video || it.id, seenAt = (local.seen[it.id] || {})[Seen.key(it.id, video)] || 0;
    return {
      metaId: it.id, type: it.type, videoId: video, name: it.name, poster: it.poster || artFor(it).poster, background: '', logo: '',
      label: ep ? epLabel({ season: +ep[1], episode: +ep[2] }) : '', time: time, duration: Math.floor(it.duration / 1000),
      isSeries: isSeries, updated: it.updated,
      pointer: isSeries && !time,   // episodio da iniziare
      finished: ended || seenAt * 1000 >= it.updated,   // segnato qui dopo averlo guardato là
      hidden: it.updated <= (local.hidden[this.hideKey(it.id)] || 0)
    };
  },
  entries: function () {
    var self = this, local = this.local();
    return this.watched().map(function (it) { return self.entry(it, local); }).filter(Boolean);
  },
  find: function (test) {
    var it = this.watched().filter(test)[0];
    return it ? this.entry(it, this.local()) : null;
  },
  forMeta: function (metaId) { return this.find(function (it) { return it.id === metaId; }); },
  forVideo: function (videoId) { return this.find(function (it) { return (it.video || it.id) === videoId; }); },

  /* "Togli da Continua" vale solo su questo TV e per questo gruppo, finché il titolo non viene guardato di nuovo */
  hideKey: function (metaId) { return People.key(metaId, People.group()); },
  hide: function (metaId) {
    var it = this.watched().filter(function (x) { return x.id === metaId; })[0];
    if (!it) return;
    var hidden = Store.get('library.hidden', {});
    hidden[this.hideKey(metaId)] = it.updated;
    Store.set('library.hidden', hidden);
  },
  /* id dei titoli iniziati o visti */
  started: function () {
    return this.watched().filter(function (it) { return it.offset || it.seen; }).map(function (it) { return it.id; });
  }
};
