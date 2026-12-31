/* Salotto — trailer in un popup sopra la scheda. */
'use strict';

/* Trailer.idsOf(meta) dà gli id dei video YouTube del titolo; Trailer.open(meta) apre il popup.
 * YouTube rifiuta le pagine aperte da file://, come l'app sul TV (errore 153, manca il referrer): il riquadro
 * apre quindi una pagina su GitHub Pages (ramo gh-pages) che contiene solo il player e fa da tramite.
 * Si comanda con postMessage, lo stesso protocollo della libreria JavaScript di YouTube, che così non serve caricare.
 * Mentre è aperto, main.js gli passa tutti i tasti con Trailer.onKey(e): il fuoco di Nav resta sul
 * pulsante della scheda, e il riquadro di YouTube non deve mai prendere quello della pagina,
 * altrimenti Indietro non arriva più a Salotto. */
var Trailer = {
  PAGE: 'https://vraffaele.github.io/salotto-tv/',
  WAIT_MS: 20000,
  ERRORS: {
    2: 'indirizzo del video non valido',
    5: 'il player non riesce a riprodurre il video su questo TV',
    100: 'il video non esiste più o è privato',
    101: 'chi ha pubblicato il video non permette di vederlo fuori da YouTube',
    150: 'chi ha pubblicato il video non permette di vederlo fuori da YouTube',
    153: 'YouTube non riconosce l\'app da cui arriva la richiesta (manca il referrer)'
  },
  STATES: { '-1': 'non iniziato', 0: 'finito', 1: 'in riproduzione', 2: 'in pausa', 3: 'caricamento', 5: 'pronto' },

  frame: null, ids: [], n: 0, state: null, failed: false, pageOk: false, hello: null, timer: null, guard: null,

  idsOf: function (meta) {
    var ids = [];
    function add(id) { if (/^[\w-]{11}$/.test(id || '') && ids.indexOf(id) < 0) ids.push(id); }
    var list = meta.trailers || [];
    list.forEach(function (t) { if (t.type === 'Trailer') add(t.source); });
    list.forEach(function (t) { add(t.source); });
    (meta.trailerStreams || []).forEach(function (t) { add(t.ytId); });
    return ids;
  },

  isOpen: function () { return $('trailer').classList.contains('open'); },

  open: function (meta) {
    var el = $('trailer'), self = this;
    if (this.isOpen()) return;
    this.ids = this.idsOf(meta);
    this.n = 0;
    if (!this.ids.length) return;
    $('tr-title').textContent = meta.name || '';
    el.style.display = 'block';
    void el.offsetWidth;   // forza il layout, così l'animazione d'ingresso parte
    el.classList.add('open');
    this.guard = setInterval(function () { self.keepKeys(); }, 250);
    this.load();
  },

  close: function () {
    if (!this.isOpen()) return;
    var el = $('trailer'), self = this;
    this.unload();
    clearInterval(this.guard);
    el.classList.remove('open');
    setTimeout(function () { if (!self.isOpen()) el.style.display = 'none'; }, 350);
    Log.info('trailer: chiuso');
  },

  load: function () {
    var self = this, f = document.createElement('iframe'), id = this.ids[this.n], tries = 0;
    this.unload();
    this.failed = false;
    $('trailer').classList.remove('fail');
    this.pageOk = false;
    this.state = null;
    this.say('Carico il trailer…');
    Log.info('trailer:', id, 'da', this.PAGE);
    f.setAttribute('allow', 'autoplay; encrypted-media');
    f.tabIndex = -1;
    f.onload = function () {
      Log.info('trailer: riquadro caricato');
      setTimeout(function () { if (self.frame === f && !self.pageOk) self.fail(null, 'la pagina del player non risponde'); }, 2000);
    };
    f.src = this.PAGE + '?v=' + id;
    this.frame = f;
    $('tr-video').appendChild(f);
    // si ripete finché il player non risponde: prima di essere pronto ignora i messaggi
    this.hello = setInterval(function () {
      if (++tries > 80) { clearInterval(self.hello); return; }
      self.post({ event: 'listening' });
    }, 250);
    this.timer = setTimeout(function () {
      if (!self.pageOk) self.fail(null, 'la pagina del player non risponde');
      else if (self.state === null) self.fail(null, 'YouTube non risponde');
      else self.fail(null, 'il video non parte (stato: ' + self.STATES[self.state] + ')');
    }, this.WAIT_MS);
  },

  /* toglie davvero il riquadro: libera memoria e decoder prima di un film */
  unload: function () {
    clearInterval(this.hello);
    clearTimeout(this.timer);
    if (this.frame) {
      this.frame.onload = null;
      this.frame.src = 'about:blank';
      removeEl(this.frame);
    }
    this.frame = null;
  },

  origin: function () { return this.PAGE.split('/').slice(0, 3).join('/'); },
  post: function (msg) {
    if (!this.frame || !this.frame.contentWindow) return;
    msg.id = 'trailer'; msg.channel = 'widget';
    this.frame.contentWindow.postMessage(JSON.stringify(msg), this.origin());
  },
  command: function (func, args) { this.post({ event: 'command', func: func, args: args || [] }); },

  onMessage: function (e) {
    var d;
    if (!this.frame || e.source !== this.frame.contentWindow || e.origin !== this.origin()) return;
    try { d = JSON.parse(e.data); } catch (err) { return; }
    if (!d || !d.event) return;
    if (d.event === 'salottoPage') { this.pageOk = true; Log.info('trailer: pagina del player pronta'); return; }
    if (d.event === 'initialDelivery' || d.event === 'onReady') {
      clearInterval(this.hello);
      if (d.event === 'onReady') {
        Log.info('trailer: player pronto');
        this.command('addEventListener', ['onStateChange']);
        this.command('addEventListener', ['onError']);
        this.command('playVideo');
      }
    }
    if (d.event === 'onError') { this.fail(d.info); return; }
    if (d.event === 'onStateChange') this.setState(d.info);
    else if (d.info && typeof d.info.playerState === 'number') this.setState(d.info.playerState);
  },

  setState: function (st) {
    if (this.failed || st === this.state) return;
    this.state = st;
    Log.info('trailer: stato', String(st), this.STATES[st] || '');
    if (st === 1) clearTimeout(this.timer);
    if (st === 0) { this.close(); return; }
    if (st === 1) this.say('<b>OK</b> pausa &nbsp;·&nbsp; <b>Indietro</b> chiudi');
    else if (st === 2) this.say('In pausa &nbsp;·&nbsp; <b>OK</b> riprendi &nbsp;·&nbsp; <b>Indietro</b> chiudi');
  },

  fail: function (code, text) {
    if (this.failed) return;
    var why = text || this.ERRORS[code] || 'errore sconosciuto';
    this.failed = true;
    $('trailer').classList.add('fail');
    clearTimeout(this.timer);
    clearInterval(this.hello);
    Log.error('trailer: ' + (code === null ? '' : 'errore ' + code + ', ') + why + ' · ' + this.ids[this.n]);
    this.say('<b class="tr-err">Il trailer non parte' + (code === null ? '' : ' · errore ' + Number(code)) + '</b><br>' + why +
      '<br><b>OK</b> ' + (this.ids.length > 1 ? 'prova un altro trailer' : 'riprova') + ' &nbsp;·&nbsp; <b>Indietro</b> chiudi');
  },

  /* solo testi nostri, mai quello che arriva dal riquadro */
  say: function (html) { $('tr-msg').innerHTML = html; },

  keepKeys: function () {
    if (this.frame && document.activeElement === this.frame) {
      this.frame.blur();
      window.focus();
      Log.info('trailer: ripreso il fuoco dal riquadro');
    }
  },

  /* tutti i tasti passano di qui mentre è aperto; true = gestito */
  onKey: function (e) {
    if (!this.isOpen()) return false;
    var k = e.keyCode;
    if (isBackKey(k) || k === KEY.STOP) this.close();
    else if (k === KEY.ENTER && this.failed) {
      this.n = (this.n + 1) % this.ids.length;
      this.load();
    } else if (k === KEY.PLAY) this.command('playVideo');
    else if (k === KEY.PAUSE) this.command('pauseVideo');
    else if (k === KEY.ENTER || k === KEY.PLAYPAUSE) this.command(this.state === 1 ? 'pauseVideo' : 'playVideo');
    return true;
  }
};
window.addEventListener('message', function (e) { Trailer.onMessage(e); });
