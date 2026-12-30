/* Salotto — TV in diretta nel player: zapping, numeri, banner del canale, elenco canali. */
'use strict';

var Live = {
  ch: null, src: 0, dial: '', zapTarget: null, listOpen: false,

  /* apre il player su un canale (dalla guida o dallo zapping) */
  open: function (ch) {
    if (!ch) return;
    var s = Screens.top();
    if (s && s.name === 'player') { this.tune(ch, 0); return; }
    Screens.push('player', { live: true, channel: ch });
  },
  tune: function (ch, src) {
    var u = ch.urls[src] || ch.urls[0];
    this.ch = ch; this.src = src; this.startedAt = Date.now(); this.retried = false;
    this.zapTarget = null;
    LiveTV.setLast(ch);
    Player.start({
      live: true, channel: ch, url: u.url, ua: u.ua,
      title: ch.name, subtitle: '', meta: { name: ch.name, logo: '' }
    });
    this.banner(ch, true);
  },
  /* chiamato da Player.fail: prova la sorgente di riserva o riprova una volta */
  onFail: function () {
    var ch = this.ch;
    if (!ch) return false;
    if (Date.now() - this.startedAt > 20000 && !this.retried) {   // il flusso si è interrotto: riprova
      var s = this.src;
      this.tune(ch, s); this.retried = true;
      toast('Segnale perso, mi ricollego…');
      return true;
    }
    if (this.src + 1 < ch.urls.length) {
      toast('Provo un\'altra sorgente per ' + ch.name + '…');
      this.tune(ch, this.src + 1);
      return true;
    }
    return false;
  },
  stop: function () {
    Guide.close();
    clearTimeout(this.osdTimer); clearTimeout(this.zapTimer); clearTimeout(this.dialTimer); clearInterval(this.tick);
    this.closeList(true);
    this.dial = ''; this.zapTarget = null; this.ch = null;
    $('lv-dial').classList.remove('show');
    $('lv-osd').classList.remove('show');
  },

  /* ---- banner con il programma in onda ---- */
  banner: function (ch, autoHide) {
    var self = this;
    ch = ch || this.ch;
    if (!ch) return;
    $('lv-num').textContent = ch.chno;
    var logo = $('lv-logo');
    logo.innerHTML = '';
    if (ch.logo) logo.appendChild(Lazy.img(ch.logo));
    logo.appendChild(h('div', 'lv-logo-txt', ch.name));
    $('lv-name').textContent = ch.name;
    $('lv-fav').style.display = LiveTV.isFav(ch) ? 'inline-block' : 'none';
    var nn = LiveTV.nowNext(ch), now = nn && nn.now, next = nn && nn.next;
    $('lv-now').textContent = now ? now.t + (now.st ? '  ·  ' + now.st : '') : (LiveTV.epgState === 'loading' ? 'Carico la guida TV…' : 'Diretta');
    $('lv-times').style.display = now ? '' : 'none';
    if (now) {
      $('lv-start').textContent = clockText(new Date(now.s));
      $('lv-end').textContent = clockText(new Date(now.e));
      $('lv-fill').style.width = Math.round(LiveTV.progress(now) * 100) + '%';
    }
    $('lv-desc').textContent = now ? now.d : '';
    $('lv-next').textContent = next ? 'Dopo, alle ' + clockText(new Date(next.s)) + ':  ' + next.t : '';
    $('lv-clock').textContent = clockText();
    $('lv-osd').classList.add('show');
    clearTimeout(this.osdTimer);
    clearInterval(this.tick);
    this.tick = setInterval(function () { if (self.osdVisible()) self.banner(self.zapTarget || self.ch, false); }, 20000);
    if (autoHide !== false) this.osdTimer = setTimeout(function () { $('lv-osd').classList.remove('show'); }, 6000);
  },
  osdVisible: function () { return $('lv-osd').classList.contains('show'); },

  /* ---- zapping: il banner cambia subito, il canale dopo una breve pausa ---- */
  zap: function (dir) {
    var base = this.zapTarget || this.ch, self = this;
    var target = LiveTV.step(base, dir);
    if (!target) return;
    this.zapTarget = target;
    this.banner(target, false);
    clearTimeout(this.zapTimer);
    this.zapTimer = setTimeout(function () { self.tune(target, 0); }, 550);
  },
  pressDigit: function (d) {
    var self = this, max = String(LiveTV.channels.length ? LiveTV.channels[LiveTV.channels.length - 1].chno : 999).length;
    this.dial = (this.dial + d).slice(0, Math.max(1, max));
    var el = $('lv-dial');
    el.textContent = this.dial + (this.dial.length < max ? '–' : '');
    el.classList.add('show');
    var match = LiveTV.byNumber(+this.dial);
    el.classList.toggle('miss', !match && this.dial.length >= max);
    clearTimeout(this.dialTimer);
    this.dialTimer = setTimeout(function () { self.commitDial(); }, this.dial.length >= max ? 400 : 1600);
  },
  commitDial: function () {
    clearTimeout(this.dialTimer);
    var n = +this.dial;
    this.dial = '';
    $('lv-dial').classList.remove('show');
    if (!n) return;
    var ch = LiveTV.byNumber(n);
    if (!ch) { toast('Nessun canale al numero ' + n); return; }
    if (this.listOpen) this.closeList();
    if (!this.ch || ch !== this.ch) this.tune(ch, 0); else this.banner(ch);
  },

  /* ---- elenco canali laterale ---- */
  openList: function () {
    var self = this, box = $('lv-items'), cur = this.zapTarget || this.ch, focusEl = null;
    box.innerHTML = '';
    LiveTV.channels.forEach(function (c) {
      var it = h('div', 'lv-item focusable');
      it.appendChild(h('div', 'lv-i-num', String(c.chno)));
      var lg = h('div', 'lv-i-logo');
      if (c.logo) lg.appendChild(Lazy.img(c.logo));
      it.appendChild(lg);
      var tx = h('div', 'lv-i-text');
      tx.appendChild(h('div', 'lv-i-name', c.name + (LiveTV.isFav(c) ? '  ★' : '')));
      var nn = LiveTV.nowNext(c);
      if (nn && nn.now) {
        tx.appendChild(h('div', 'lv-i-now', nn.now.t));
        var bar = h('div', 'lv-i-bar'), f = h('div', 'lv-i-fill');
        f.style.width = Math.round(LiveTV.progress(nn.now) * 100) + '%';
        bar.appendChild(f); tx.appendChild(bar);
      }
      it.appendChild(tx);
      if (c === self.ch) it.classList.add('selected');
      if (c === cur) focusEl = it;
      it._ch = c;
      it._onEnter = function () { self.closeList(); if (c !== self.ch) self.tune(c, 0); else self.banner(c); };
      box.appendChild(it);
    });
    this.listOpen = true;
    $('lv-list').classList.add('show');
    $('screen-player').classList.add('list-on');
    $('lv-osd').classList.remove('show');
    Nav.setScope($('lv-list'));
    if (focusEl) Nav.focus(focusEl); else Nav.first();
  },
  closeList: function (silent) {
    if (!this.listOpen) return;
    this.listOpen = false;
    $('lv-list').classList.remove('show');
    $('screen-player').classList.remove('list-on');
    Nav.blur();
    Nav.setScope($('screen-player'));
    $('lv-items').innerHTML = '';
    if (!silent) this.banner();
  },

  /* guida a griglia sopra il video, che continua */
  openGuide: function (ch) {
    this.closeList(true);
    $('lv-osd').classList.remove('show');
    Guide.open(ch);
  },

  onKey: function (e) {
    var k = e.keyCode;
    if (k >= 48 && k <= 57) { this.pressDigit(String(k - 48)); return true; }
    if (this.dial && k === KEY.ENTER) { this.commitDial(); return true; }
    if (this.dial && isBackKey(k)) {
      this.dial = ''; clearTimeout(this.dialTimer); $('lv-dial').classList.remove('show'); return true;
    }
    if (this.listOpen) {
      if (isBackKey(k) || k === KEY.CH_LIST || k === KEY.RIGHT) { this.closeList(); return true; }
      if (k === KEY.LEFT || k === KEY.GREEN || k === KEY.GUIDE) { this.openGuide(Nav.current && Nav.current._ch); return true; }
      if (k === KEY.CH_UP) { Nav.move('up'); return true; }
      if (k === KEY.CH_DOWN) { Nav.move('down'); return true; }
      return false;   // frecce e OK li gestisce Nav dentro all'elenco
    }
    switch (k) {
      case KEY.UP: case KEY.CH_UP: this.zap(1); return true;
      case KEY.DOWN: case KEY.CH_DOWN: this.zap(-1); return true;
      case KEY.ENTER: case KEY.LEFT: case KEY.CH_LIST: this.openList(); return true;
      case KEY.RIGHT: case KEY.INFO:
        if (this.osdVisible()) $('lv-osd').classList.remove('show'); else this.banner();
        return true;
      case KEY.PRE_CH: {
        var p = LiveTV.previous();
        if (p) this.tune(p, 0); else toast('Nessun canale precedente');
        return true;
      }
      case KEY.RED: {
        var ch = this.ch;
        if (!ch) return true;
        toast(LiveTV.toggleFav(ch) ? '★  ' + ch.name + ' aggiunto ai preferiti' : ch.name + ' tolto dai preferiti');
        this.banner(ch);
        return true;
      }
      case KEY.GREEN: case KEY.GUIDE: this.openGuide(this.ch); return true;
      case KEY.YELLOW: Player.openMenu(); return true;
      case KEY.STOP: Screens.back(); return true;
      case KEY.PLAY: case KEY.PAUSE: case KEY.PLAYPAUSE: case KEY.FF: case KEY.RW: return true;
    }
    return false;   // Indietro: torna alla guida
  }
};
