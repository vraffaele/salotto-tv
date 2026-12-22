/* Salotto — schermata "PC spento": il server di streaming non risponde. */
'use strict';

/* PcAlert.open({ onOnline }) mostra la schermata sopra quella corrente.
 * "Riprova" verifica subito il PC; se risponde, la schermata si chiude con un'animazione
 * e chiama onOnline (per esempio per far partire la sorgente scelta).
 * "Sfoglia il catalogo" (o Indietro) la chiude e si continua a navigare.
 * Mentre è aperta, main.js le passa tutti i tasti con PcAlert.onKey(e).
 * La pillola "PC spento" nella barra della Home la riapre. */
var PcAlert = {
  el: null, prevScope: null, prevFocus: null, opts: null, busy: false, tick: null, shown: false,

  isOpen: function () { return !!this.el && this.el.classList.contains('open'); },

  init: function () {
    var self = this;
    this.el = $('pc-alert');
    $('pc-retry')._onEnter = function () { self.retry(); };
    $('pc-browse')._onEnter = function () { self.close(); };
    $('pc-pill')._onEnter = function () { self.open(); };
    StreamServer.onState(function (st, prev) { self.onState(st, prev); });
    StreamServer.watchNet();
    this.onState(StreamServer.state, null);
  },

  /* stato del PC cambiato (anche dai tentativi automatici) */
  onState: function (st, prev) {
    var off = st === 'offline';
    document.body.classList.toggle('pc-off', off);
    $('pc-pill-l').textContent = StreamServer.noNet ? 'TV senza rete' : 'PC spento';
    if (st === 'online' && prev === 'offline') {
      if (this.isOpen()) this.success();
      else toast(this.movedText() || (this.wasNoNet ? 'Il TV è di nuovo connesso: i torrent sono disponibili'
        : 'Il PC di casa è acceso: i torrent sono di nuovo disponibili'), 4000);
    }
    this.wasNoNet = off && StreamServer.noNet;
    if (this.isOpen() && off) this.renderInfo();
  },

  open: function (opts) {
    if (this.isOpen()) { this.opts = opts || this.opts; return; }
    this.opts = opts || {};
    this.shown = true;
    this.busy = false;
    var el = this.el;
    el.classList.remove('ok', 'fail', 'checking');
    $('pc-retry-l').textContent = 'Riprova';
    this.renderInfo();
    el.style.display = 'block';
    void el.offsetWidth;   // forza il layout, così l'animazione d'ingresso parte
    el.classList.add('open');
    this.prevScope = Nav.scope;
    this.prevFocus = Nav.current;
    Nav.setScope(el);
    Nav.focus($('pc-retry'));
    var self = this;
    clearInterval(this.tick);
    this.tick = setInterval(function () { self.renderInfo(); }, 1000);
  },

  close: function (cb) {
    if (!this.isOpen()) return;
    var el = this.el, self = this;
    clearInterval(this.tick);
    el.classList.remove('open');
    Nav.blur();
    Nav.setScope(this.prevScope || document.body);
    var pf = this.prevFocus;
    if (pf && Nav.scope.contains(pf) && pf.offsetParent !== null) Nav.focus(pf);
    else if (!Nav.valid()) Nav.first();
    setTimeout(function () { if (!self.isOpen()) el.style.display = 'none'; }, 450);
    if (cb) cb();
  },

  retry: function () {
    if (this.busy) return;
    var self = this, el = this.el;
    this.busy = true;
    el.classList.remove('fail');
    el.classList.add('checking');
    $('pc-retry-l').textContent = 'Controllo…';
    StreamServer.probe().then(function (st) {
      if (st !== 'offline' || !self.isOpen() || StreamServer.noNet) return st;
      // l'indirizzo salvato non risponde: cerco il PC nella rete (può aver cambiato IP)
      $('pc-retry-l').textContent = 'Cerco il PC…';
      return StreamServer.relocate(true).then(function () { return StreamServer.state; });
    }).then(function (st) {
      self.busy = false;
      el.classList.remove('checking');
      $('pc-retry-l').textContent = 'Riprova';
      if (!self.isOpen()) return;
      if (st === 'online') { self.success(); return; }
      // scossone e messaggio: ancora niente
      el.classList.remove('fail');
      void el.offsetWidth;
      el.classList.add('fail');
      self.renderInfo();
    });
  },

  /* "il PC ha cambiato indirizzo", se è appena successo */
  movedText: function () {
    var m = StreamServer.moved;
    if (!m || m.to !== StreamServer.base()) return '';
    StreamServer.moved = null;
    return 'Il PC ha cambiato indirizzo: ora è ' + m.to.replace(/^https?:\/\//, '').replace(':' + StreamServer.PORT, '') + '.';
  },

  /* il PC risponde: spunta verde, poi si chiude e si riprende da dove si era */
  success: function () {
    var self = this, onOnline = this.opts && this.opts.onOnline;
    this.el.classList.remove('fail', 'checking');
    this.el.classList.add('ok');
    $('pc-title').textContent = 'Il PC è acceso';
    var moved = this.movedText();
    $('pc-desc').textContent = (moved ? moved + ' ' : '') +
      (onOnline ? 'Faccio partire la sorgente che avevi scelto.' : 'I torrent sono di nuovo disponibili. Buona visione!');
    $('pc-info').textContent = '';
    clearInterval(this.tick);
    setTimeout(function () { self.close(onOnline); }, 1300);
  },

  renderInfo: function () {
    if (this.el.classList.contains('ok')) return;
    var fail = this.el.classList.contains('fail');
    if (StreamServer.noNet) {
      $('pc-title').textContent = 'Il TV non è connesso';
      $('pc-desc').textContent = 'Il TV ha perso la connessione alla rete di casa, quindi non raggiunge il PC. ' +
        'Controlla il Wi-Fi o il cavo del TV: appena torna, riprendo da solo.';
      $('pc-info').textContent = StreamServer.checkedAt ? 'Ultimo controllo alle ' + clockText(new Date(StreamServer.checkedAt)) + '   ·   riprovo da solo' : '';
      return;
    }
    $('pc-title').textContent = fail ? 'Ancora niente' : 'Il PC di casa è spento';
    $('pc-desc').textContent = fail
      ? 'Non risponde e non l\'ho trovato nella rete di casa. Accendilo e apri Stremio. Se il PC è già acceso, prova a riavviare il TV (o la sua connessione) e poi Riprova.'
      : 'Puoi sfogliare il catalogo e guardare i link diretti, ma i torrent partono solo con il PC acceso e Stremio aperto.';
    var base = StreamServer.base().replace(/^https?:\/\//, '');
    var info = base ? 'PC ' + base : '';
    if (StreamServer.checkedAt) {
      var next = Math.max(0, Math.ceil((StreamServer.checkedAt + StreamServer.RETRY_MS - Date.now()) / 1000));
      info += '   ·   ultimo controllo alle ' + clockText(new Date(StreamServer.checkedAt)) +
        (StreamServer.relocating ? '   ·   cerco il PC nella rete…'
          : StreamServer.retryTimer ? (next ? '   ·   riprovo da solo tra ' + next + ' s' : '   ·   riprovo…') : '');
    }
    $('pc-info').textContent = info;
  },

  /* tutti i tasti passano di qui mentre è aperta; true = gestito */
  onKey: function (e) {
    if (!this.isOpen()) return false;
    var k = e.keyCode;
    if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) this.close();
    else if (k === KEY.LEFT) Nav.move('left');
    else if (k === KEY.RIGHT) Nav.move('right');
    else if (k === KEY.ENTER && Nav.current && Nav.current._onEnter) Nav.current._onEnter();
    return true;
  },

  /* all'avvio: se il PC è spento la schermata compare una volta, dopo lo splash */
  checkAtStart: function () {
    var self = this;
    if (!StreamServer.base()) return;
    StreamServer.probe().then(function (st) {
      if (st !== 'offline' || self.shown) return;
      (function wait() {
        if (!Splash.gone) { setTimeout(wait, 300); return; }
        setTimeout(function () {
          var top = Screens.top();
          if (!self.shown && StreamServer.isOffline() && top && top.name === 'home' && !Dropdown.isOpen()) self.open();
        }, 1500);
      })();
    });
  }
};
