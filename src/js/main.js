/* Salotto — avvio e gestione dei tasti del telecomando. */
'use strict';

function registerKeys() {
  if (!window.tizen || !tizen.tvinputdevice) return;
  ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
    'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'ChannelUp', 'ChannelDown',
    'ChannelList', 'PreviousChannel', 'Info', 'Guide', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
  ].forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
}

function activate(el) {
  if (!el) return;
  if (el.tagName === 'INPUT') { el.focus(); return; }   // apre la tastiera del TV
  if (el._onEnter) el._onEnter();
}

document.addEventListener('keydown', function (e) {
  var k = e.keyCode, ae = document.activeElement;

  // Mentre si scrive in un campo di testo la tastiera del TV ha la precedenza
  if (ae && ae.tagName === 'INPUT') {
    if (k === KEY.IME_DONE || k === KEY.ENTER) {
      e.preventDefault(); ae.blur();
      if (ae._onSubmit) ae._onSubmit();
      return;
    }
    if (k === KEY.IME_CANCEL || k === KEY.BACK || k === KEY.ESC) { e.preventDefault(); ae.blur(); return; }
    if (k === KEY.UP || k === KEY.DOWN) ae.blur();
    else return;
  }

  if (k === KEY.BLUE) { toggleLog(); e.preventDefault(); return; }
  if (PcAlert.onKey(e) || Trailer.onKey(e) || Guide.onKey(e)) { e.preventDefault(); return; }
  var s = Screens.top();
  if (s && s.onKey && s.onKey(e)) { e.preventDefault(); return; }

  switch (k) {
    case KEY.LEFT: Nav.move('left'); break;
    case KEY.RIGHT: Nav.move('right'); break;
    case KEY.UP: Nav.move('up'); break;
    case KEY.DOWN: Nav.move('down'); break;
    case KEY.ENTER: activate(Nav.current); break;
    case KEY.BACK: case KEY.ESC: case KEY.BACKSPACE: Screens.back(); break;
    default: return;
  }
  e.preventDefault();
});

// Se si preme Home durante un film, mette in pausa il decoder e salva il punto
document.addEventListener('visibilitychange', function () {
  var s = Screens.top();
  if (document.hidden) Trailer.close();
  if (!document.hidden && s && s.name === 'home') s.syncLibrary();   // magari si è guardato qualcosa sul telefono
  if (!s || s.name !== 'player' || !Player.av) return;
  if (document.hidden) { Player.saveProgress(); try { Player.av.suspend(); } catch (e) {} }
  else { try { Player.av.restore(); } catch (e) {} }
});

function tickClock() { $('clock').textContent = clockText(); }

(function boot() {
  registerKeys();
  applyLite();
  tickClock();
  setInterval(tickClock, 10000);
  setTimeout(function () { Splash.done(); }, 8000);   // in ogni caso, dopo 8 s si entra
  // i font arrivano dopo: riallinea la linea rossa sotto la sezione attiva
  [600, 1600, 3000].forEach(function (ms) { setTimeout(function () { Screens.map.home.markTabs(); }, ms); });
  if (!(window.webapis && webapis.avplay)) document.body.classList.add('no-tizen');
  Log.info('Salotto', APP_VERSION, navigator.userAgent);
  PcAlert.init();
  PcAlert.checkAtStart();   // il PC con il server di streaming è acceso?
  LiveTV.migrate();
  Seen.migrate();
  Refract.restore().then(function () {
    Refract.flush(true);   // spunte rimaste da mandare
    return Refract.pull();
  }).then(null, function (e) { Log.error('refract visti', e.message); });
  Addons.init().then(function () {
    Log.info('addon:', Addons.list.map(function (a) { return a.manifest.name; }));
    Screens.push('home');
  }, function (e) {
    Log.error('avvio', e.message);
    Screens.push('home');
  });
})();
