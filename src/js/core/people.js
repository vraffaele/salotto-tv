/* Salotto — le persone di questo TV e chi è seduto sul divano. */
'use strict';

/* people: [{ id, name, color }] — sofa: id di chi è seduto.
 * Gli id non cambiano e non si riusano: "p1" è la prima persona, le altre ne ricevono uno casuale.
 * Alla persona appartengono i visti (Seen), al gruppo i punti di ripresa (Progress).
 * Il gruppo è l'insieme degli id seduti: "p1" da sola, "p1+pabc" in due. */
var People = {
  MAX: 5,
  FIRST: 'p1',
  COLORS: ['#ff4655', '#3b9cff', '#2ecc71', '#ffb020', '#a66bff', '#ff7ac2', '#1fc8c8', '#ff7a30'],

  list: function () { return Store.get('people', null) || [{ id: this.FIRST, name: '', color: this.COLORS[0] }]; },
  get: function (id) { return this.list().filter(function (p) { return p.id === id; })[0] || null; },
  nameOf: function (p) { return p.name || 'Tu'; },

  /* id di chi è seduto, nell'ordine dell'elenco: mai vuoto */
  present: function () {
    var sofa = Store.get('sofa', []), ids = this.list().map(function (p) { return p.id; });
    var on = ids.filter(function (id) { return sofa.indexOf(id) >= 0; });
    return on.length ? on : ids.slice(0, 1);
  },
  seated: function (id) { return this.present().indexOf(id) >= 0; },
  /* fa sedere o alzare; false se resterebbe il divano vuoto */
  toggle: function (id) {
    var on = this.present(), i = on.indexOf(id);
    if (i < 0) on.push(id);
    else if (on.length === 1) return false;
    else on.splice(i, 1);
    Store.set('sofa', on);
    return true;
  },

  groupOf: function (ids) { return ids.slice().sort().join('+'); },
  group: function () { return this.groupOf(this.present()); },
  /* Chiave dei dati di una persona o di un gruppo. La prima persona da sola usa quella senza suffisso,
   * dove i dati c'erano già prima delle persone: non serve spostare nulla. */
  key: function (name, who) { return who === this.FIRST ? name : name + '.' + who; },

  freeColor: function () {
    var used = this.list().map(function (p) { return p.color; });
    return this.COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0];
  },
  add: function (name, color) {
    var l = this.list(), p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, color: color };
    if (l.length >= this.MAX) return null;
    l.push(p);
    Store.set('people', l);
    return p;
  },
  update: function (id, name, color) {
    Store.set('people', this.list().map(function (p) { return p.id === id ? { id: id, name: name, color: color } : p; }));
  },
  /* Toglie la persona con i suoi visti e i progressi di tutti i gruppi in cui c'era */
  remove: function (id) {
    var self = this, l = this.list(), on = this.present(), seen = Store.get('seen', {});
    if (l.length < 2 || !this.get(id)) return false;
    var groups = l.reduce(function (sets, p) {
      return p.id === id ? sets : sets.concat(sets.map(function (s) { return s.concat(p.id); }));
    }, [[id]]);
    groups.forEach(function (g) { Store.del(self.key('progress', self.groupOf(g))); });
    Store.del(this.key('tonight.dismissed', id));
    delete seen[id];
    Store.set('seen', seen);
    Store.set('people', l.filter(function (p) { return p.id !== id; }));
    Store.set('sofa', on.filter(function (x) { return x !== id; }));
    return true;
  }
};
