/* Salotto — conti della guida a griglia: caselle di ogni canale, orari, spostamenti (senza disegnare niente). */
'use strict';

/* Una casella è { s, e, p }: p è il programma, null dove la guida non dice niente.
 * Le caselle di un canale coprono sempre tutta la finestra, senza buchi né sovrapposizioni:
 * così ci si sposta allo stesso modo anche sui canali senza guida. */
var EpgGrid = {
  STEP: 30 * 60000,
  EMPTY: 2 * 3600000,         // le parti senza guida sono a pezzi di due ore
  PRIME: [21, 30],            // prima serata

  floor: function (t) {
    var d = new Date(t);
    d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
    return d.getTime();
  },
  /* finestra della griglia: da due ore fa a dove arriva la guida, tra 6 e 30 ore da adesso */
  range: function (now, horizon) {
    return {
      from: this.floor(now - 2 * 3600000),
      to: this.floor(Math.max(now + 6 * 3600000, Math.min(horizon || 0, now + 30 * 3600000))) + this.STEP
    };
  },
  cells: function (list, from, to) {
    var out = [], at = from, self = this;
    function empty(end) {
      while (at < end) {
        var next = Math.min(end, from + (Math.floor((at - from) / self.EMPTY) + 1) * self.EMPTY);
        out.push({ s: at, e: next, p: null });
        at = next;
      }
    }
    (list || []).forEach(function (p) {
      var s = Math.max(p.s, at), e = Math.min(p.e, to);
      if (e <= s) return;                       // fuori dalla finestra, o già coperto da quello prima
      if (s - at < 60000) s = at; else empty(s);
      out.push({ s: s, e: e, p: p });
      at = e;
    });
    empty(to);
    return out;
  },
  /* indice della casella che contiene t (la prima o l'ultima se è fuori) */
  indexAt: function (cells, t) {
    for (var i = 0; i < cells.length; i++) if (t < cells[i].e) return i;
    return cells.length - 1;
  },
  /* Orario da tenere passando da un canale all'altro: adesso, se il programma è in onda, altrimenti il suo inizio */
  anchor: function (cell, now) { return cell.s <= now && cell.e > now ? now : cell.s; },
  /* Inizio della parte visibile (lunga span) perché la casella si legga; resta com'è se si vede già bene */
  view: function (start, span, cell, range) {
    var seen = Math.min(cell.e, start + span) - Math.max(cell.s, start);
    if (seen < Math.min(cell.e - cell.s, 45 * 60000)) start = this.floor(cell.s);
    return Math.max(range.from, Math.min(start, range.to - span));
  },
  /* la prossima prima serata: quella di oggi, o di domani se è già passata (dalle 23) */
  prime: function (now) {
    var d = new Date(now);
    if (d.getHours() >= 23) d.setDate(d.getDate() + 1);
    d.setHours(this.PRIME[0], this.PRIME[1], 0, 0);
    return d.getTime();
  },
  day: function (t, now) {
    var a = new Date(t), b = new Date(now);
    a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0);
    var n = Math.round((a - b) / 86400000);
    return n === 0 ? 'Oggi' : n === 1 ? 'Domani' : n === -1 ? 'Ieri' :
      ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'][a.getDay()];
  },
  length: function (ms) {
    var m = Math.max(1, Math.round(ms / 60000)), hh = Math.floor(m / 60);
    return (hh ? hh + ' h' : '') + (hh && m % 60 ? ' ' : '') + (m % 60 || !hh ? m % 60 + ' min' : '');
  }
};
