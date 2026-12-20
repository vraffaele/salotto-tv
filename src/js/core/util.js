/* Salotto — costanti, tasti del telecomando e piccole utilità DOM. */
'use strict';

var APP_VERSION = '0.3.0';

var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13,
  BACK: 10009, ESC: 27, BACKSPACE: 8,
  PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, FF: 417, RW: 412,
  RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
  CH_UP: 427, CH_DOWN: 428, CH_LIST: 10073, PRE_CH: 10190, INFO: 457,
  IME_DONE: 65376, IME_CANCEL: 65385
};

function $(id) { return document.getElementById(id); }
function h(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}
function pad2(n) { n = Math.floor(n); return (n < 10 ? '0' : '') + n; }
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return (hh ? hh + ':' + pad2(mm) : mm) + ':' + pad2(ss);
}
function typeLabel(t) {
  return { movie: 'Film', series: 'Serie', channel: 'Canali', tv: 'TV', anime: 'Anime' }[t] || t;
}
function epLabel(v) {
  if (!v || v.season === undefined || v.episode === undefined) return '';
  return 'S' + pad2(v.season) + 'E' + pad2(v.episode);
}
function toast(msg, ms) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 3000);
}
