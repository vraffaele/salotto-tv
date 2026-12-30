/* Salotto — guardare le serie insieme: chi aspettare, chi le segue per conto suo, chi è rimasto indietro. */
'use strict';

/* Si ricava tutto dai progressi dei gruppi e dai visti delle persone di questo TV. Un gruppo segue una serie finché
 * è nel suo "Continua a guardare". L'ospite non conta. */
var Together = {
  AGREED: 6 * 3600000,   // "Guarda lo stesso" vale per tutta la serata, non solo per un episodio
  agreed: {},            // serie per cui si è già scelto di non aspettare, e senza chi
  confirmed: {},         // lo stesso, per la conferma chiesta una volta sola passando all'episodio successivo

  /* le serie seguite da un gruppo: { <id titolo>: ultimo punto } */
  following: function (ids) {
    var all = Progress.of(ids), last = {}, out = {};
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (e.isSeries && (!last[e.metaId] || e.updated >= last[e.metaId].updated)) last[e.metaId] = e;
    });
    Object.keys(last).forEach(function (id) { if (Progress.inContinue(last[id])) out[id] = last[id]; });
    return out;
  },

  /* Chi manca di quelli con cui si sta guardando la serie, e non ha ancora visto l'episodio.
   * Nessuno se chi è seduto l'ha già visto: lo sta rivedendo.
   * goingOn: si passa da soli all'episodio successivo; si chiede ancora, una volta, anche a chi ha già scelto */
  missing: function (metaId, videoId, goingOn) {
    var self = this, here = People.sitting(), out = [], ok = (goingOn ? this.confirmed : this.agreed)[metaId];
    if (!here.length) return out;
    People.groups().forEach(function (g) {
      var on = g.filter(function (id) { return here.indexOf(id) >= 0; });
      if (!on.length || on.length === g.length || !self.following(g)[metaId] || Seen.has(metaId, videoId, on)) return;
      g.forEach(function (id) {
        if (on.indexOf(id) < 0 && out.indexOf(id) < 0 && !Seen.has(metaId, videoId, [id])) out.push(id);
      });
    });
    if (ok && Date.now() - ok.at < this.AGREED && out.every(function (id) { return ok.ids.indexOf(id) >= 0; })) return [];
    return out;
  },
  agree: function (metaId, ids, goingOn) {
    this.agreed[metaId] = { ids: ids, at: Date.now() };
    if (goingOn) this.confirmed[metaId] = this.agreed[metaId];
  },
  /* l'ultimo episodio che hanno visto sia i presenti sia chi manca */
  rewatch: function (meta, ids) {
    var title = Seen.title(meta.id, People.sitting().concat(ids));
    return sortedVideos(meta).filter(function (v) { return v.season > 0 && title[Seen.key(meta.id, v.id)]; }).pop() || null;
  },

  /* Le serie che altri seguono senza nessuno dei presenti: { <id titolo>: [persone] } */
  followers: function () {
    var self = this, here = People.sitting(), out = {};
    if (!here.length) return out;   // l'ospite da solo non vede cosa guardano gli altri
    People.groups().forEach(function (g) {
      if (g.some(function (id) { return here.indexOf(id) >= 0; })) return;
      Object.keys(self.following(g)).forEach(function (metaId) {
        var l = out[metaId] = out[metaId] || [];
        g.forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); });
      });
    });
    Object.keys(out).forEach(function (k) { out[k] = out[k].map(People.get, People); });
    return out;
  },

  /* Lo stesso per una serie: [{ person, last: il suo ultimo punto, has(video): l'ha visto o iniziato }] */
  apart: function (metaId) {
    var self = this, here = People.sitting(), data = Seen.all(), out = [];
    if (!here.length) return out;
    People.groups().forEach(function (g) {
      if (g.some(function (id) { return here.indexOf(id) >= 0; })) return;
      var last = self.following(g)[metaId];
      if (last) g.forEach(function (id) {
        var a = out.filter(function (x) { return x.person.id === id; })[0];
        if (!a) {
          a = { person: People.get(id), last: last };
          a.has = function (v) { return v.id === a.last.videoId || !!((data[id] || {})[metaId] || {})[Seen.key(metaId, v.id)]; };
          out.push(a);
        } else if (last.updated > a.last.updated) a.last = last;
      });
    });
    return out;
  },

  /* Chi, tra i presenti, non ha visto episodi che un altro presente ha visto: [{ person, videos }]. Speciali esclusi */
  behind: function (meta) {
    var data = Seen.all(), here = People.sitting();
    if (here.length < 2) return [];
    function seen(id, v) { return ((data[id] || {})[meta.id] || {})[Seen.key(meta.id, v.id)]; }
    var watched = sortedVideos(meta).filter(function (v) {
      return v.season > 0 && here.some(function (id) { return seen(id, v); });
    });
    return here.map(function (id) {
      return { person: People.get(id), videos: watched.filter(function (v) { return !seen(id, v); }) };
    }).filter(function (b) { return b.videos.length; });
  },
  /* "S01E04, S01E06–S02E01": gli episodi di fila si uniscono; al massimo 3 pezzi */
  ranges: function (meta, videos) {
    var all = sortedVideos(meta).map(function (v) { return v.id; }), parts = [], prev = -2;
    videos.forEach(function (v) {
      var i = all.indexOf(v.id);
      if (i === prev + 1) parts[parts.length - 1][1] = v; else parts.push([v, v]);
      prev = i;
    });
    var text = parts.slice(0, 3).map(function (p) { return epLabel(p[0]) + (p[0] === p[1] ? '' : '–' + epLabel(p[1])); }).join(', ');
    return text + (parts.length > 3 ? '…' : '');
  }
};
