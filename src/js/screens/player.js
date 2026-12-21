/* Salotto — schermata del player. */
'use strict';

/* ================= PLAYER ================= */
Screens.register('player', {
  show: function (p) {
    document.documentElement.classList.add('playing');
    document.body.classList.add('playing');
    if (p.live) Live.tune(p.channel, 0); else Player.start(p);
  },
  leave: function () { Live.stop(); Player.stop(); document.documentElement.classList.remove('playing'); document.body.classList.remove('playing', 'live'); $('screen-player').classList.remove('live'); },
  onKey: function (e) { return Player.onKey(e); }
});
