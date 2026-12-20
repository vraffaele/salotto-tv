/* Salotto — stack delle schermate, uscita, splash. */
'use strict';

var Screens = {
  stack: [], map: {},
  register: function (name, obj) { obj.name = name; obj.el = $('screen-' + name); this.map[name] = obj; },
  top: function () { return this.stack[this.stack.length - 1]; },
  push: function (name, params) {
    var cur = this.top();
    if (cur) {
      cur.lastFocus = Nav.current;
      if (cur.hide) cur.hide();
      cur.el.classList.remove('active');
    }
    var s = this.map[name];
    this.stack.push(s);
    s.el.classList.add('active');
    Nav.setScope(s.el);
    Nav.blur();
    s.show(params || {});
  },
  back: function () {
    if (this.stack.length <= 1) { exitApp(); return; }
    var cur = this.stack.pop();
    if (cur.leave) cur.leave();
    cur.el.classList.remove('active');
    var prev = this.top();
    prev.el.classList.add('active');
    Nav.setScope(prev.el);
    Nav.blur();
    if (prev.resume) prev.resume();
    if (!Nav.valid()) {
      if (prev.lastFocus && prev.el.contains(prev.lastFocus) && prev.lastFocus.offsetParent !== null) Nav.focus(prev.lastFocus);
      else Nav.first();
    }
  }
};

var exitArmed = 0;
function exitApp() {
  if (Date.now() - exitArmed < 2500) {
    try { tizen.application.getCurrentApplication().exit(); } catch (e) { toast('(nel browser non si può uscire)'); }
    return;
  }
  exitArmed = Date.now();
  toast('Premi di nuovo Indietro per chiudere Salotto', 2500);
}

/* ---------- splash iniziale ---------- */
var Splash = {
  start: Date.now(), gone: false,
  done: function () {
    if (this.gone) return;
    this.gone = true;
    var wait = Math.max(0, 1400 - (Date.now() - this.start));
    setTimeout(function () {
      var s = $('splash');
      s.classList.add('out');
      setTimeout(function () { s.style.display = 'none'; }, 700);
    }, wait);
  }
};
