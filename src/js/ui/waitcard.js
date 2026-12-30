/* Salotto — "Aspettami": la domanda prima di andare avanti senza chi sta guardando la serie con noi. */
'use strict';

/* WaitCard.open({ people, title, text, actions: [{ label, onPick }] }): la prima voce è quella a fuoco.
 * Mentre è aperta le frecce girano solo tra i suoi pulsanti; Indietro vale come la prima voce: si aspetta. */
var WaitCard = {
  el: null, scope: null, from: null, back: null,
  isOpen: function () { return !!this.el; },
  open: function (o) {
    this.close(true);
    var self = this, box = this.el = h('div', 'wait'), card = h('div', 'wait-card'), who = h('div', 'wait-who');
    o.people.forEach(function (p) {
      var fig = h('div', 'wait-fig');
      fig.appendChild(SofaArt.person(People.nameOf(p), p.color));
      who.appendChild(fig);
    });
    card.appendChild(who);
    card.appendChild(h('div', 'wait-title', o.title));
    card.appendChild(h('div', 'wait-text', o.text));
    var row = h('div', 'wait-actions');
    o.actions.forEach(function (a) {
      row.appendChild(makeButton(a.label, function () { self.close(); if (a.onPick) a.onPick(); }));
    });
    card.appendChild(row);
    box.appendChild(card);
    Screens.top().el.appendChild(box);
    this.back = o.actions[0].onPick;
    this.from = Nav.current;
    this.scope = Nav.scope;
    Nav.setScope(box);
    Nav.focus(row.firstChild);
  },
  close: function (silent) {
    if (!this.el) return;
    removeEl(this.el);
    this.el = null;
    Nav.setScope(this.scope);
    if (!silent) Nav.focus(this.from);
  },
  /* true se il tasto non deve andare oltre */
  onKey: function (e) {
    if (isBackKey(e.keyCode)) { this.close(); if (this.back) this.back(); return true; }
    return [KEY.LEFT, KEY.RIGHT, KEY.UP, KEY.DOWN, KEY.ENTER].indexOf(e.keyCode) < 0;
  }
};
