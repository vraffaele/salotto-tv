/* Salotto — fallback <video> per provare l'app nel browser del PC. */
'use strict';

var Html5AV = (function () {
  var v = null, L = {}, state = 'NONE';
  function fire(name, arg) { if (L[name]) L[name](arg); }
  function el() {
    if (v) return v;
    v = document.createElement('video');
    v.id = 'html5-video';
    var scr = $('screen-player');
    scr.insertBefore(v, scr.firstChild);
    v.addEventListener('waiting', function () { fire('onbufferingstart'); });
    v.addEventListener('playing', function () { fire('onbufferingcomplete'); });
    v.addEventListener('timeupdate', function () { if (v) fire('oncurrentplaytime', Math.floor(v.currentTime * 1000)); });
    v.addEventListener('ended', function () { fire('onstreamcompleted'); });
    return v;
  }
  return {
    open: function (url) { el().src = url; state = 'IDLE'; },
    setListener: function (l) { L = l || {}; },
    setDisplayRect: function () {}, setDisplayMethod: function () {}, setSilentSubtitle: function () {},
    prepareAsync: function (ok, ko) {
      var vv = el(), done = false;
      function meta() { if (done) return; done = true; state = 'READY'; ok(); }
      function err() { if (done) return; done = true; ko('PLAYER_ERROR_CONNECTION_FAILED'); }
      vv.addEventListener('loadedmetadata', meta);
      vv.addEventListener('error', err);
      vv.load();
    },
    play: function () { var p = el().play(); if (p && p.catch) p.catch(function () {}); state = 'PLAYING'; },
    pause: function () { el().pause(); state = 'PAUSED'; },
    stop: function () { if (v) v.pause(); state = 'IDLE'; },
    close: function () {
      L = {};
      if (v) { v.removeAttribute('src'); v.load(); if (v.parentNode) v.parentNode.removeChild(v); v = null; }
      state = 'NONE';
    },
    seekTo: function (ms, ok) { el().currentTime = ms / 1000; if (ok) setTimeout(ok, 0); },
    getCurrentTime: function () { return v ? Math.floor(v.currentTime * 1000) : 0; },
    getDuration: function () { return v && isFinite(v.duration) ? Math.floor(v.duration * 1000) : 0; },
    getState: function () { return state; },
    getTotalTrackInfo: function () { return []; },
    setSelectTrack: function () {}, suspend: function () {}, restore: function () {}
  };
})();
