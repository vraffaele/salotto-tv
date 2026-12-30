/* Salotto — l'aspetto dei personaggi: che cosa si può scegliere. I disegni sono in ui/sofaart.js. */
'use strict';

/* Un aspetto è { skin, hair, beard, hairColor, glasses, extra }: solo le chiavi qui sotto, salvate con la persona.
 * La prima voce di ogni elenco è quella di chi non ha ancora scelto (e dell'ospite). */
var Look = {
  skin: [
    { v: 'light', label: 'Chiara', color: '#f3d3b5', shade: '#e3bd9c' }, { v: 'pale', label: 'Molto chiara', color: '#fbe6d6', shade: '#eccbb4' },
    { v: 'amber', label: 'Ambrata', color: '#dfae82', shade: '#c8946a' }, { v: 'olive', label: 'Olivastra', color: '#c18a5b', shade: '#a87246' },
    { v: 'brown', label: 'Scura', color: '#94603a', shade: '#7c4d2c' }, { v: 'dark', label: 'Molto scura', color: '#6d452c', shade: '#563420' }
  ],
  hair: [
    { v: 'none', label: 'Senza' }, { v: 'short', label: 'Corti' }, { v: 'quiff', label: 'Ciuffo' }, { v: 'spiky', label: 'A punte' },
    { v: 'curly', label: 'Ricci' }, { v: 'afro', label: 'Afro' }, { v: 'bob', label: 'Caschetto' }, { v: 'long', label: 'Lunghi' },
    { v: 'tail', label: 'Coda' }, { v: 'bun', label: 'Chignon' }, { v: 'braids', label: 'Trecce' }
  ],
  beard: [
    { v: 'none', label: 'Senza' }, { v: 'moustache', label: 'Baffi' }, { v: 'goatee', label: 'Pizzetto' },
    { v: 'short', label: 'Barba corta' }, { v: 'long', label: 'Barba lunga' }
  ],
  hairColor: [
    { v: 'brown', label: 'Castano', color: '#7d4c2c' }, { v: 'darkbrown', label: 'Castano scuro', color: '#4d3022' }, { v: 'black', label: 'Nero', color: '#3b3648' },
    { v: 'blond', label: 'Biondo', color: '#e8bb55' }, { v: 'red', label: 'Rosso', color: '#c9552c' }, { v: 'grey', label: 'Grigio', color: '#9aa0ad' },
    { v: 'white', label: 'Bianco', color: '#f2f2f5' }, { v: 'blue', label: 'Blu', color: '#3f6fe0' }, { v: 'pink', label: 'Rosa', color: '#f277b0' },
    { v: 'green', label: 'Verde', color: '#3aa76d' }
  ],
  glasses: [{ v: 'none', label: 'Senza' }, { v: 'round', label: 'Tondi' }, { v: 'square', label: 'Quadrati' }, { v: 'sun', label: 'Da sole' }],
  extra: [
    { v: 'none', label: 'Nessuno' }, { v: 'cap', label: 'Cappellino' }, { v: 'beanie', label: 'Berretto di lana' },
    { v: 'headphones', label: 'Cuffie' }, { v: 'bow', label: 'Fiocco' }, { v: 'crown', label: 'Corona' }
  ],
  PARTS: ['skin', 'hair', 'beard', 'hairColor', 'glasses', 'extra'],

  /* la voce scelta; la prima se manca o non si conosce */
  option: function (part, v) { return this[part].filter(function (o) { return o.v === v; })[0] || this[part][0]; },
  /* un aspetto completo e valido, qualunque cosa ci sia di salvato */
  fix: function (look) {
    var self = this, out = {};
    this.PARTS.forEach(function (k) { out[k] = self.option(k, look && look[k]).v; });
    return out;
  },
  /* la voce prima (d = -1) o dopo (d = 1) in un elenco, girando in tondo */
  step: function (list, i, d) { return list[(i + d + list.length) % list.length]; },
  /* A caso ma credibile: barba, occhiali e accessorio ogni tanto, colori di fantasia di rado */
  random: function () {
    var self = this, out = {};
    function pick(list) { return list[Math.floor(Math.random() * list.length)].v; }
    ['skin', 'hair'].forEach(function (k) { out[k] = pick(self[k]); });
    out.hairColor = pick(Math.random() < 0.85 ? this.hairColor.slice(0, 6) : this.hairColor);
    ['beard', 'glasses', 'extra'].forEach(function (k) { out[k] = Math.random() < 0.35 ? pick(self[k].slice(1)) : 'none'; });
    return out;
  }
};
