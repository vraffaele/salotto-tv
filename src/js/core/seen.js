/* Salotto — elenco dei visti: film ed episodi, guardati qui o segnati a mano. */
'use strict';

/* Separato da Progress (che tiene solo le ultime 400 voci) e compatto:
 *   { <persona>: { <id titolo>: { <episodio>: <data in secondi> } } }
 * L'episodio è l'id del video senza l'id del titolo ("tt1:2:3" → "2:3"); per i film è "".
 * Oggi c'è una sola persona, PERSON: altre si aggiungono accanto senza rifare i dati (#30). */
var Seen = {
  PERSON: 'p1',
  REWATCH: 12 * 3600,   // finito di nuovo dopo più di 12 ore dalla prima volta: lo si sta rivedendo

  /* La prima volta l'elenco nasce dagli episodi e film già finiti in Progress */
  migrate: function () {
    if (Store.get('seen', null)) return;
    var all = Progress.all(), mine = {}, data = {}, self = this;
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (!e.finished) return;
      mine[e.metaId] = mine[e.metaId] || {};
      mine[e.metaId][self.key(e.metaId, k)] = Math.floor((e.updated || Date.now()) / 1000);
    });
    data[this.PERSON] = mine;
    Store.set('seen', data);
  },
  mine: function () { this.migrate(); return Store.get('seen', {})[this.PERSON] || {}; },
  key: function (metaId, videoId) {
    if (videoId === metaId) return '';
    return videoId.indexOf(metaId + ':') === 0 ? videoId.slice(metaId.length + 1) : videoId;
  },
  /* data (in secondi) in cui è stato visto, 0 se non visto */
  dateOf: function (metaId, videoId) { return (this.mine()[metaId] || {})[this.key(metaId, videoId)] || 0; },
  has: function (metaId, videoId) { return this.dateOf(metaId, videoId) > 0; },

  /* Segna o toglie; chi era già visto tiene la sua data. Restituisce gli id cambiati davvero. */
  set: function (metaId, videoIds, on) {
    this.migrate();
    var self = this, data = Store.get('seen', {}), mine = data[this.PERSON] = data[this.PERSON] || {};
    var title = mine[metaId] || {}, now = Math.floor(Date.now() / 1000);
    var changed = videoIds.filter(function (id) {
      var k = self.key(metaId, id);
      if (!!title[k] === on) return false;
      if (on) title[k] = now; else delete title[k];
      return true;
    });
    if (!changed.length) return changed;
    if (Object.keys(title).length) mine[metaId] = title; else delete mine[metaId];
    Store.set('seen', data);
    return changed;
  },
  /* Visti altrove (Refract): dates = { <id video>: <secondi> }. Aggiunge soltanto; restituisce quanti.
   * Un punto di ripresa più recente resta: lo si sta rivedendo. */
  add: function (metaId, dates) {
    this.migrate();
    var self = this, data = Store.get('seen', {}), mine = data[this.PERSON] = data[this.PERSON] || {};
    var title = mine[metaId] = mine[metaId] || {};
    var ids = Object.keys(dates).filter(function (id) {
      var k = self.key(metaId, id);
      if (title[k]) return false;
      title[k] = dates[id];
      return true;
    });
    if (!ids.length) return 0;
    Store.set('seen', data);
    Progress.setFinished(ids.filter(function (id) {
      var e = Progress.get(id);
      return e && e.updated / 1000 < dates[id];
    }), true);
    return ids.length;
  },
  /* A mano: aggiorna anche i punti di ripresa, senza toccarne la data */
  mark: function (metaId, videoIds, on) {
    var changed = this.set(metaId, videoIds, on);
    Progress.setFinished(videoIds, on);
    return changed;
  },

  /* Episodi già usciti da S1E1 a questo (per uno speciale: solo gli speciali) */
  upTo: function (meta, video) {
    var special = !(video.season > 0), out = [], vids = sortedVideos(meta);
    for (var i = 0; i < vids.length; i++) {
      if (!(vids[i].season > 0) === special && !isFuture(vids[i])) out.push(vids[i]);
      if (vids[i].id === video.id) break;
    }
    return out;
  },
  season: function (meta, season) {
    return sortedVideos(meta).filter(function (v) { return (v.season || 0) === season && !isFuture(v); });
  },

  /* L'episodio da proporre: { video, startAt, duration, state }.
   * state: 'next' c'è qualcosa da vedere, 'wait' in pari e ne usciranno altri, 'done' serie finita */
  next: function (meta) {
    var self = this, vids = sortedVideos(meta), title = this.mine()[meta.id] || {}, last = Progress.lastForMeta(meta.id);
    var regular = vids.filter(function (v) { return v.season > 0; });
    if (!regular.length) regular = vids;
    function seenAt(v) { return title[self.key(meta.id, v.id)] || 0; }
    function indexOf(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
    function result(v, state) { return { video: v || null, startAt: 0, duration: 0, state: state }; }

    var at = last ? indexOf(vids, last.videoId) : -1;
    if (at >= 0 && !last.finished && (last.time > 0 || last.pointer)) {
      return { video: vids[at], startAt: last.time, duration: last.duration, state: 'next' };
    }
    // da dove si riparte: l'ultimo guardato, o quello prima se gli è stata tolta la spunta;
    // chi non ha mai guardato qui riparte dal più avanti che ha segnato
    var base = null, i, lastAt = 0;
    if (at >= 0) {
      for (i = at; i >= 0 && !base; i--) if (seenAt(vids[i])) base = vids[i];
      if (last.finished && seenAt(vids[at]) && last.updated / 1000 - seenAt(vids[at]) > this.REWATCH) lastAt = last.updated / 1000;
    } else {
      for (i = regular.length - 1; i >= 0 && !base; i--) if (seenAt(regular[i])) base = regular[i];
    }
    /* il primo da vedere dopo base. Rivedendo una serie contano solo le spunte messe dopo */
    function after(list) {
      var j = base ? indexOf(list, base.id) : -1;
      if (j < 0) return null;
      for (j++; j < list.length; j++) {
        if (isFuture(list[j])) return null;
        if (!seenAt(list[j]) || seenAt(list[j]) < lastAt) return list[j];
      }
      return null;
    }
    var out = regular.filter(function (v) { return !isFuture(v); });
    var v = after(base && indexOf(regular, base.id) < 0 ? vids : regular) ||
      out.filter(function (x) { return !seenAt(x); })[0];
    if (v) return result(v, 'next');
    if (out.length < regular.length) return result(out[0] || vids[0], out.length ? 'wait' : 'next');
    return result(after(vids) || out[0] || vids[0], 'done');   // finita: restano al più gli speciali
  }
};
