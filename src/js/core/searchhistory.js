/* Salotto — ultime ricerche fatte, salvate sul TV. */
'use strict';

var SearchHistory = {
  MAX: 8,
  /* maiuscole e spazi non contano: "Spider Man" e "spiderman" sono la stessa ricerca */
  key: function (q) { return String(q).toLowerCase().replace(/\s+/g, ''); },
  list: function () {
    var l = Store.get('searches', []);
    return Array.isArray(l) ? l.filter(function (q) { return typeof q === 'string' && q; }) : [];
  },
  without: function (q) {
    var self = this, k = this.key(q);
    return this.list().filter(function (x) { return self.key(x) !== k; });
  },
  add: function (q) {
    q = String(q).trim().replace(/\s+/g, ' ');
    if (q) Store.set('searches', [q].concat(this.without(q)).slice(0, this.MAX));
  },
  remove: function (q) { Store.set('searches', this.without(q)); },
  clear: function () { Store.del('searches'); }
};
