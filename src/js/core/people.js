/* Salotto — le persone di questo TV e chi è seduto sul divano. */
'use strict';

/* people: [{ id, name, color, look }] (look: l'aspetto, vedi Look) — sofa: id di chi è seduto.
 * Gli id non cambiano e non si riusano: "p1" è la prima persona, le altre ne ricevono uno casuale.
 * Alla persona appartengono i visti (Seen), al gruppo i punti di ripresa (Progress).
 * Il gruppo è l'insieme degli id seduti: "p1" da sola, "p1+pabc" in due. */
var People = {
  MAX: 5,
  FIRST: 'p1',
  COLORS: ['#ff4655', '#3b9cff', '#2ecc71', '#ffb020', '#a66bff', '#ff7ac2', '#1fc8c8', '#ff7a30'],

  list: function () { return Store.get('people', null) || [{ id: this.FIRST, name: '', color: this.COLORS[0] }]; },
  get: function (id) {
    return id === this.GUEST.id ? this.GUEST : this.list().filter(function (p) { return p.id === id; })[0] || null;
  },
  nameOf: function (p) { return p.name || 'Tu'; },
  /* "Anna", "Anna e Marco"… per parlare di qualcuno a chi è seduto */
  names: function (people) {
    var l = people.map(function (p) { return p.name || 'la prima persona'; }), last = l.pop();
    return l.length ? l.join(', ') + ' e ' + last : last;
  },

  /* L'ospite non è una persona del gruppo: finché c'è, la cronologia non resta sul TV (vedi Store.guest).
   * Da solo parte da zero. Se l'app si chiude se ne va, e si ritrova chi era seduto prima di lui. */
  GUEST: { id: 'guest', name: 'Ospite', color: '#b8c0d0' },
  guest: false,
  sofa: null,   // con l'ospite: id delle persone sedute con lui, solo in memoria

  /* id delle persone sedute, nell'ordine dell'elenco; vuoto solo se c'è l'ospite da solo */
  sitting: function () {
    var sofa = this.guest ? this.sofa : Store.get('sofa', []), ids = this.list().map(function (p) { return p.id; });
    var on = ids.filter(function (id) { return sofa.indexOf(id) >= 0; });
    return on.length || this.guest ? on : ids.slice(0, 1);
  },
  /* id di chi guarda: mai vuoto. L'ospite conta solo quando è da solo */
  present: function () {
    var on = this.sitting();
    return on.length ? on : [this.GUEST.id];
  },
  /* tutti quelli da disegnare sul divano, ospite compreso */
  seats: function () {
    return this.sitting().map(this.get, this).concat(this.guest ? [this.GUEST] : []);
  },
  seated: function (id) { return id === this.GUEST.id ? this.guest : this.sitting().indexOf(id) >= 0; },
  /* fa sedere o alzare; false se resterebbe il divano vuoto */
  toggle: function (id) {
    var on = this.sitting(), i = on.indexOf(id);
    if (this.seated(id) && this.seats().length === 1) return false;
    if (id === this.GUEST.id) {
      this.guest = !this.guest;
      Store.guest = this.guest ? {} : null;
    } else if (i < 0) on.push(id);
    else on.splice(i, 1);
    this.sit(on);
    return true;
  },
  sit: function (ids) {
    if (this.guest) this.sofa = ids;
    else Store.set('sofa', ids);
  },

  groupOf: function (ids) { return ids.slice().sort().join('+'); },
  /* tutti i gruppi possibili, come elenchi di id */
  groups: function () {
    return this.list().reduce(function (sets, p) {
      return sets.concat(sets.map(function (s) { return s.concat(p.id); }));
    }, [[]]).slice(1);
  },
  group: function () { return this.groupOf(this.present()); },
  /* cambia quando la Home va ridisegnata: altro gruppo, o ospite arrivato o andato via */
  state: function () { return this.group() + (this.guest ? ' ospite' : ''); },
  /* Chiave dei dati di una persona o di un gruppo. La prima persona da sola usa quella senza suffisso,
   * dove i dati c'erano già prima delle persone: non serve spostare nulla. */
  key: function (name, who) { return who === this.FIRST ? name : name + '.' + who; },

  freeColor: function () {
    var used = this.list().map(function (p) { return p.color; });
    return this.COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0];
  },
  add: function (name, color, look) {
    var l = this.list(), p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, color: color, look: look };
    if (l.length >= this.MAX) return null;
    l.push(p);
    Store.set('people', l);
    return p;
  },
  update: function (id, name, color, look) {
    Store.set('people', this.list().map(function (p) { return p.id === id ? { id: id, name: name, color: color, look: look || p.look } : p; }));
  },
  /* Toglie la persona con i suoi visti e i progressi di tutti i gruppi in cui c'era */
  remove: function (id) {
    var self = this, l = this.list();
    if (l.length < 2 || !this.get(id)) return false;
    var groups = this.groups().filter(function (g) { return g.indexOf(id) >= 0; });
    Store.raw(function () {
      var seen = Store.get('seen', {});
      groups.forEach(function (g) { Store.del(self.key('progress', self.groupOf(g))); });
      Store.del(self.key('tonight.dismissed', id));
      delete seen[id];
      Store.set('seen', seen);
    });
    var on = this.sitting().filter(function (x) { return x !== id; });
    Store.set('people', l.filter(function (p) { return p.id !== id; }));
    this.sit(on);
    return true;
  }
};
