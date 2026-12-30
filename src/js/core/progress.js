/* Salotto — progressi di visione e "Continua a guardare". */
'use strict';

/* ---------- Progressi e "Continua a guardare" ---------- */
/* I punti sono di chi guarda insieme: un elenco per gruppo (People.group), al massimo MAX voci ciascuno.
 * Quello della prima persona da sola è "progress", com'era prima delle persone; gli altri "progress.<gruppo>". */
var Progress = {
  MAX: 400,
  of: function (ids) { return Store.get(People.key('progress', People.groupOf(ids)), {}); },
  all: function () { return this.of(People.present()); },
  store: function (all) { Store.set(People.key('progress', People.group()), all); },
  get: function (videoId) { return this.newer(this.settled(this.all()[videoId]), Library.forVideo(videoId)); },
  /* Un punto lasciato a metà vale come finito se poi tutti i presenti l'hanno visto altrove: con altre persone
   * o su Refract. seen: tutti i visti, se si sono già letti */
  settled: function (e, seen) {
    if (!e || e.finished) return e;
    var at = Seen.dateOf(e.metaId, e.videoId, null, seen), out = {};
    if (!at || at < Math.floor(e.updated / 1000)) return e;
    Object.keys(e).forEach(function (k) { out[k] = e[k]; });
    out.finished = true;
    return out;
  },
  /* tra il punto di questo TV e quello dell'account Stremio vale il più recente */
  newer: function (mine, other) { return other && (!mine || other.updated > mine.updated) ? other : mine || null; },
  save: function (e) {
    Seen.migrate();   // prima che le voci più vecchie vengano tolte
    var all = this.all();
    e.updated = Date.now();
    all[e.videoId] = e;
    var keys = Object.keys(all);
    if (keys.length > this.MAX) {
      keys.sort(function (a, b) { return all[a].updated - all[b].updated; });
      keys.slice(0, keys.length - this.MAX).forEach(function (k) { delete all[k]; });
    }
    this.store(all);
    if (e.finished) Seen.set(e.metaId, [e.videoId], true);
  },
  /* Spunta messa o tolta a mano. Non cambia "updated", così l'ordine di "Continua a guardare" resta quello.
   * Togliendola torna il punto di ripresa; se il video era finito un episodio riparte da zero, un film sparisce. */
  setFinished: function (videoIds, on) {
    var all = this.all(), changed = false;
    videoIds.forEach(function (id) {
      var e = all[id];
      if (!e || !!e.finished === on) return;
      changed = true;
      e.finished = on;
      if (on || e.time / e.duration <= 0.92) return;
      if (e.isSeries) e.time = 0; else delete all[id];
    });
    if (changed) this.store(all);
  },
  /* Dopo le spunte a mano: cosa mostrare in "Continua a guardare" per la serie (vedi Seen.next) */
  setNext: function (metaId, label, state) {
    var all = this.all(), last = this.lastForMeta(metaId), e = last && all[last.videoId];
    if (last && !e) e = all[last.videoId] = last;   // arrivava da Stremio: da qui in poi la segue anche il TV
    if (!e || (e.next && e.next.label === label && e.next.state === state)) return;
    e.next = { label: label, state: state };
    this.store(all);
  },
  inContinue: function (e) {
    return !e.hidden && (e.isSeries ? !(e.next && e.next.state === 'done') : !e.finished);
  },
  lastForMeta: function (metaId) {
    var all = this.all(), best = null;
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (e.metaId === metaId && (!best || e.updated > best.updated)) best = e;
    });
    return this.newer(this.settled(best), Library.forMeta(metaId));
  },
  continueList: function () {
    var all = this.all(), byMeta = {}, self = this, seen = Seen.all();
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (!byMeta[e.metaId] || e.updated > byMeta[e.metaId].updated) byMeta[e.metaId] = e;
    });
    Object.keys(byMeta).forEach(function (k) { byMeta[k] = self.settled(byMeta[k], seen); });
    Library.entries().forEach(function (e) { byMeta[e.metaId] = self.newer(byMeta[e.metaId], e); });
    return Object.keys(byMeta).map(function (k) { return byMeta[k]; })
      .filter(this.inContinue)
      .sort(function (a, b) { return b.updated - a.updated; })
      .slice(0, 20);
  },
  hideMeta: function (metaId) {
    var all = this.all();
    Object.keys(all).forEach(function (k) { if (all[k].metaId === metaId) all[k].hidden = true; });
    this.store(all);
    Library.hide(metaId);
  }
};
