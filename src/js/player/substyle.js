/* Salotto — aspetto dei sottotitoli: dimensione, colore, sfondo e posizione. */
'use strict';

/* Vale per tutti i sottotitoli che arrivano come testo (esterni e nel file). Quelli a immagini li disegna il TV.
 * La scelta è in Store 'subStyle': { size, color, bg, pos }; quello che manca o non è valido torna al primo aspetto
 * di Salotto (normale, bianco, solo ombra, in basso). */
var SubStyle = {
  SAMPLE: 'Ecco i tuoi sottotitoli',
  MAX_H: 380,   // altezza massima in px: oltre, il testo salirebbe fino al titolo del video
  OPTIONS: [
    { key: 'size', title: 'Dimensione', def: 'normal', values: [
      { v: 'small', label: 'Piccola', px: 40 }, { v: 'normal', label: 'Normale', px: 48 },
      { v: 'large', label: 'Grande', px: 60 }, { v: 'xlarge', label: 'Molto grande', px: 74 }] },
    { key: 'color', title: 'Colore', def: 'white', values: [{ v: 'white', label: 'Bianco' }, { v: 'yellow', label: 'Giallo' }] },
    { key: 'bg', title: 'Sfondo', def: 'none', values: [{ v: 'none', label: 'Nessuno' }, { v: 'box', label: 'Semitrasparente' }] },
    { key: 'pos', title: 'Posizione', def: 'low', values: [{ v: 'low', label: 'Normale' }, { v: 'high', label: 'Più in alto' }] }
  ],

  /* valore scelto per un'opzione: { v, label, … } */
  current: function (o) {
    var v = (Store.get('subStyle', null) || {})[o.key];
    function find(x) { return o.values.filter(function (y) { return y.v === x; })[0]; }
    return find(v) || find(o.def);
  },
  set: function (key, v) {
    var s = {};
    this.OPTIONS.forEach(function (o) { s[o.key] = this.current(o).v; }, this);
    s[key] = v;
    Store.set('subStyle', s);
  },
  /* valore successivo (dir 1) o precedente (dir -1), in tondo */
  step: function (o, dir) {
    var i = o.values.indexOf(this.current(o)), n = o.values.length;
    this.set(o.key, o.values[(i + dir + n) % n].v);
  },

  /* applica l'aspetto a un riquadro .p-subs o .sub-demo; se le righe sono troppe rimpicciolisce il testo */
  apply: function (el) {
    var c = {};
    this.OPTIONS.forEach(function (o) { c[o.key] = this.current(o); }, this);
    el.classList.toggle('sub-yellow', c.color.v === 'yellow');
    el.classList.toggle('sub-box', c.bg.v === 'box');
    el.classList.toggle('sub-high', c.pos.v === 'high');
    var px = c.size.px;
    function size() { el.style.fontSize = px + 'px'; el.style.lineHeight = Math.round(px * 1.29) + 'px'; }
    size();
    while (el.offsetHeight > this.MAX_H && px > 24) { px -= 2; size(); }
  }
};
