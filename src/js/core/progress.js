/* Salotto — progressi di visione e "Continua a guardare". */
'use strict';

/* ---------- Progressi e "Continua a guardare" ---------- */
var Progress = {
  all: function () { return Store.get('progress', {}); },
  get: function (videoId) { return this.all()[videoId] || null; },
  save: function (e) {
    var all = this.all();
    e.updated = Date.now();
    all[e.videoId] = e;
    var keys = Object.keys(all);
    if (keys.length > 400) {
      keys.sort(function (a, b) { return all[a].updated - all[b].updated; });
      keys.slice(0, keys.length - 400).forEach(function (k) { delete all[k]; });
    }
    Store.set('progress', all);
  },
  lastForMeta: function (metaId) {
    var all = this.all(), best = null;
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (e.metaId === metaId && (!best || e.updated > best.updated)) best = e;
    });
    return best;
  },
  continueList: function () {
    var all = this.all(), byMeta = {};
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (!byMeta[e.metaId] || e.updated > byMeta[e.metaId].updated) byMeta[e.metaId] = e;
    });
    return Object.keys(byMeta).map(function (k) { return byMeta[k]; })
      .filter(function (e) { return !e.hidden && (e.isSeries || !e.finished); })
      .sort(function (a, b) { return b.updated - a.updated; })
      .slice(0, 20);
  },
  hideMeta: function (metaId) {
    var all = this.all();
    Object.keys(all).forEach(function (k) { if (all[k].metaId === metaId) all[k].hidden = true; });
    Store.set('progress', all);
  }
};
