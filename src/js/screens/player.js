/* Salotto — schermata del player. */
'use strict';

/* ================= PLAYER ================= */
Screens.register('player', {
  show: function (p) { document.body.classList.add('playing'); Player.start(p); },
  leave: function () { Player.stop(); document.body.classList.remove('playing'); },
  onKey: function (e) { return Player.onKey(e); }
});
