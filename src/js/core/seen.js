/* Salotto — elenco dei visti: film ed episodi, guardati qui o segnati a mano. */
'use strict';

/* Separato da Progress (che tiene solo le ultime 400 voci) e compatto:
 *   { <persona>: { <id titolo>: { <episodio>: <data in secondi> } } }
 * L'episodio è l'id del video senza l'id del titolo ("tt1:2:3" → "2:3"); per i film è "".
 * Quello che si segna vale per tutti i presenti (People.present). Un episodio risulta visto
 * quando l'hanno visto tutti: chi è rimasto indietro detta il passo. */
var Seen = {
  REWATCH: 12 * 3600,   // finito di nuovo dopo più di 12 ore dalla prima volta: lo si sta rivedendo

  /* La prima volta l'elenco nasce dagli episodi e film già finiti in Progress */
  migrate: function () {
    if (Store.get('seen', null)) return;
    var all = Store.get('progress', {}), mine = {}, data = {}, self = this;
    Object.keys(all).forEach(function (k) {
      var e = all[k];
      if (!e.finished) return;
      mine[e.metaId] = mine[e.metaId] || {};
      mine[e.metaId][self.key(e.metaId, k)] = Math.floor((e.updated || Date.now()) / 1000);
    });
    data[People.FIRST] = mine;
    Store.set('seen', data);
  },
  all: function () { this.migrate(); return Store.get('seen', {}); },
  of: function (person) { return this.all()[person] || {}; },
  /* id dei titoli visti, anche solo in parte, da almeno uno dei presenti */
  titles: function () {
    var data = this.all(), out = {};
    People.present().forEach(function (p) { Object.keys(data[p] || {}).forEach(function (id) { out[id] = true; }); });
    return Object.keys(out);
  },
  /* gli episodi del titolo visti da tutti: { <episodio>: <data dell'ultimo che l'ha visto> } */
  title: function (metaId, who, data) {
    data = data || this.all();
    return (who || People.present()).map(function (p) { return (data[p] || {})[metaId] || {}; }).reduce(function (a, b) {
      var both = {};
      Object.keys(a).forEach(function (k) { if (b[k]) both[k] = Math.max(a[k], b[k]); });
      return both;
    });
  },
  key: function (metaId, videoId) {
    if (videoId === metaId) return '';
    return videoId.indexOf(metaId + ':') === 0 ? videoId.slice(metaId.length + 1) : videoId;
  },
  /* data (in secondi) in cui è stato visto, 0 se non visto. who: id delle persone, se non sono i presenti;
   * data: tutti i visti, se si sono già letti */
  dateOf: function (metaId, videoId, who, data) { return this.title(metaId, who, data)[this.key(metaId, videoId)] || 0; },
  has: function (metaId, videoId, who) { return this.dateOf(metaId, videoId, who) > 0; },

  /* Segna o toglie a tutti i presenti; chi l'aveva già visto tiene la sua data.
   * Restituisce gli id cambiati davvero, per almeno uno. */
  set: function (metaId, videoIds, on) {
    var self = this, data = this.all(), now = Math.floor(Date.now() / 1000), changed = {};
    People.present().forEach(function (p) {
      var mine = data[p] = data[p] || {}, title = mine[metaId] || {};
      videoIds.forEach(function (id) {
        var k = self.key(metaId, id);
        if (!!title[k] === on) return;
        if (on) title[k] = now; else delete title[k];
        changed[id] = true;
      });
      if (Object.keys(title).length) mine[metaId] = title; else delete mine[metaId];
    });
    if (Object.keys(changed).length) Store.set('seen', data);
    return videoIds.filter(function (id) { return changed[id]; });
  },
  /* Visti altrove (Refract) da una persona: dates = { <id video>: <secondi> }. Aggiunge soltanto; restituisce quanti.
   * Un punto di ripresa più recente resta (vedi Progress.settled): lo si sta rivedendo. */
  add: function (person, metaId, dates) {
    var self = this, data = this.all(), mine = data[person] = data[person] || {};
    var title = mine[metaId] = mine[metaId] || {};
    var ids = Object.keys(dates).filter(function (id) {
      var k = self.key(metaId, id);
      if (title[k]) return false;
      title[k] = dates[id];
      return true;
    });
    if (!ids.length) return 0;
    Store.set('seen', data);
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
    var self = this, vids = sortedVideos(meta), title = this.title(meta.id), last = Progress.lastForMeta(meta.id);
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
