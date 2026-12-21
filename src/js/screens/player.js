/* Salotto — schermata del player. */
'use strict';

/* ================= PLAYER ================= */
Screens.register('player', {
  show: function (p) { document.documentElement.classList.add('playing'); document.body.classList.add('playing'); Player.start(p); },
  leave: function () { Player.stop(); document.documentElement.classList.remove('playing'); document.body.classList.remove('playing'); },
  onKey: function (e) { return Player.onKey(e); }
});
