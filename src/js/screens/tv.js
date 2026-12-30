/* Salotto — sezione TV della Home: canali in diretta con "in onda ora" dalla guida. */
'use strict';

var TvGuide = {
  rows: [], cards: [], dial: '',

  active: function () {
    var home = Screens.map.home;
    return home.section === 'tv' && Screens.top() === home;
  },

  /* chiamato da Home.load per la sezione TV */
  render: function (inner, token, keepFocus) {
    var self = this, home = Screens.map.home;
    this.token = token;
    this.cards = []; this.rows = [];
    if (!LiveTV.configured()) { this.renderEmpty(inner, keepFocus); return; }
    var mark = makeRow('Canali in diretta', true);
    mark.classList.add('tv-row');
    inner.insertBefore(mark, inner.firstChild);
    this.mark = mark;
    Hero.render({ name: 'TV in diretta', kicker: 'Canali', description: 'Carico l\'elenco dei canali…' });
    LiveTV.load().then(function () {
      if (home.loadToken !== token) return;
      self.build(inner, keepFocus);
      LiveTV.loadEpg();
    }, function (e) {
      if (home.loadToken !== token) return;
      Log.error('tv', e.message);
      clearSkeleton(mark);
      mark.querySelector('.row-title').textContent = 'Canali in diretta';
      mark._inner.appendChild(h('div', 'empty tv-empty', 'Non riesco a scaricare l\'elenco dei canali (' + e.message + '). ' +
        'Controlla la connessione o l\'indirizzo della playlist in Impostazioni → TV in diretta.'));
      var fix = makeButton('Apri le impostazioni della TV', function () { TvGuide.openSettings(); }, 'small');
      mark._inner.appendChild(fix);
      Hero.render({ name: 'TV in diretta', kicker: 'Canali', description: 'Elenco dei canali non disponibile.' });
      Splash.done();
    });
  },

  /* nessuna playlist: Salotto non include canali, si aggiunge la propria */
  renderEmpty: function (inner, keepFocus) {
    var row = makeRow('Canali in diretta');
    row.classList.add('tv-row');
    var card = h('div', 'card ch-card ch-add focusable');
    var box = h('div', 'ch-img');
    box.appendChild(h('div', 'ch-plus', '+'));
    card.appendChild(box);
    card.appendChild(h('div', 'ch-now', 'Aggiungi la tua playlist'));
    card._onFocus = function () { TvGuide.emptyHero(); };
    card._onEnter = function () { TvGuide.openSettings(); };
    row._inner.appendChild(card);
    inner.insertBefore(row, inner.firstChild);
    this.emptyHero();
    Splash.done();
    var home = Screens.map.home;
    if (!keepFocus && !home.userMoved && Screens.top() === home) Nav.focus(card);
  },
  emptyHero: function () {
    Hero.render({
      name: 'La tua TV in diretta', kicker: 'Canali', extraChip: 'Playlist M3U',
      description: 'Salotto non include canali: aggiungi la tua playlist M3U, anche dal telefono con un QR. ' +
        'Poi qui trovi i canali, il programma in onda e lo zapping col telecomando.'
    });
  },
  openSettings: function () {
    Screens.map.settings.cat = 'livetv';
    Screens.push('settings');
    Screens.map.settings.toPanel();
  },

  build: function (inner, keepFocus) {
    var self = this, chans = LiveTV.channels, before = this.mark;
    this.cards = []; this.rows = [];
    function addRow(title, list, cls) {
      if (!list.length) return;
      var row = makeRow(title);
      row.classList.add('tv-row');
      if (cls) row.classList.add(cls);
      list.forEach(function (c) { row._inner.appendChild(self.card(c)); });
      inner.insertBefore(row, before);
      self.rows.push(row);
    }
    var last = LiveTV.last();
    var recent = [];
    if (last) recent.push(last);
    var prev = LiveTV.previous();
    if (prev && prev !== last) recent.push(prev);
    var favs = LiveTV.favChannels();
    addRow('Preferiti', favs, 'tv-favs');
    if (!favs.length && recent.length) addRow('Visti di recente', recent);

    // righe per gruppo se la playlist ne ha più di uno, altrimenti a blocchi di numeri
    var groups = [], byGroup = {};
    chans.forEach(function (c) {
      var g = c.group || 'Altri canali';
      if (!byGroup[g]) { byGroup[g] = []; groups.push(g); }
      byGroup[g].push(c);
    });
    this.multiGroup = groups.length > 1;
    if (groups.length > 1 && groups.length <= 30) {
      groups.forEach(function (g) { addRow(g === 'Undefined' ? 'Altri canali' : g, byGroup[g]); });
    } else {
      for (var i = 0; i < chans.length; i += 30) {
        var part = chans.slice(i, i + 30);
        addRow('Canali ' + part[0].chno + '–' + part[part.length - 1].chno, part);
      }
    }
    removeEl(this.mark);
    this.mark = null;
    this.updateStatus();
    Splash.done();
    var home = Screens.map.home;
    if (!keepFocus && !home.userMoved && Screens.top() === home) {
      var want = null;
      for (var j = 0; j < this.cards.length && last; j++) if (this.cards[j]._ch === last) { want = this.cards[j]; break; }
      Nav.focus(want || this.cards[0]);
    }
    clearInterval(this.timer);
    this.timer = setInterval(function () { if (self.active()) self.refresh(); }, 60000);
  },

  card: function (c) {
    var self = this, card = h('div', 'card ch-card focusable');
    var box = h('div', 'ch-img');
    if (c.logo) box.appendChild(Lazy.img(c.logo));
    box.appendChild(h('div', 'ch-fallback', c.name));
    box.appendChild(h('div', 'ch-num', String(c.chno)));
    var star = h('div', 'ch-star', '★');
    box.appendChild(star);
    card.appendChild(box);
    var now = h('div', 'ch-now');
    var bar = h('div', 'ch-bar'), fill = h('div', 'ch-fill');
    bar.appendChild(fill);
    card.appendChild(now);
    card.appendChild(bar);
    card._ch = c;
    card._els = { now: now, fill: fill, bar: bar, star: star };
    card._onFocus = function () { self.hero(c, true); };
    card._onEnter = function () { Live.open(c); };
    this.paint(card);
    this.cards.push(card);
    return card;
  },
  paint: function (card) {
    var c = card._ch, e = card._els, nn = LiveTV.nowNext(c);
    e.star.style.display = LiveTV.isFav(c) ? 'block' : 'none';
    if (nn && nn.now) {
      e.now.textContent = nn.now.t;
      e.bar.style.visibility = 'visible';
      e.fill.style.width = Math.round(LiveTV.progress(nn.now) * 100) + '%';
    } else {
      e.now.textContent = c.name;
      e.bar.style.visibility = 'hidden';
    }
  },
  hero: function (c, delayed) {
    var nn = LiveTV.nowNext(c), now = nn && nn.now, next = nn && nn.next;
    var o = {
      kicker: c.chno + '  ·  ' + c.name + (LiveTV.isFav(c) ? '  ★' : ''),
      name: now ? now.t : c.name,
      extraChip: 'In diretta',
      releaseInfo: now ? clockText(new Date(now.s)) + ' – ' + clockText(new Date(now.e)) : '',
      runtime: next ? 'Poi alle ' + clockText(new Date(next.s)) + ': ' + next.t : '',
      genres: this.multiGroup && c.group && c.group !== 'Undefined' ? [c.group] : [],
      description: now ? (now.st ? now.st + ' — ' : '') + now.d : this.noGuideText(),
      background: now && now.i ? now.i : ''
    };
    if (delayed) Hero.show(o); else Hero.render(o);
  },
  noGuideText: function () {
    if (!LiveTV.epgUrl()) return 'Guida dei programmi non configurata. Premi OK per guardare il canale.';
    if (LiveTV.epgState === 'loading') return 'Sto scaricando la guida dei programmi…';
    if (LiveTV.epgState === 'error') return 'Guida dei programmi non disponibile in questo momento. Premi OK per guardare il canale.';
    return 'Nessuna informazione sul programma in onda. Premi OK per guardare il canale.';
  },
  updateStatus: function () {
    var first = this.rows[0];
    if (!first) return;
    var t = first.querySelector('.row-title');
    var st = t.querySelector('.tv-status') || t.appendChild(h('span', 'tv-status'));
    st.textContent = LiveTV.epgState === 'loading' ? 'aggiorno la guida TV…' : '';
  },
  refresh: function () {
    var self = this;
    this.cards.forEach(function (c) { self.paint(c); });
    this.updateStatus();
    var cur = Nav.current;
    if (cur && cur._ch && this.active()) this.hero(cur._ch, false);
  },

  onKey: function (e) {
    var k = e.keyCode, self = this;
    if (k >= 48 && k <= 57) {
      this.dial = (this.dial + (k - 48)).slice(0, 4);
      var el = $('tv-dial');
      el.textContent = this.dial;
      el.classList.add('show');
      clearTimeout(this.dialTimer);
      this.dialTimer = setTimeout(function () {
        var n = +self.dial;
        self.dial = '';
        el.classList.remove('show');
        var ch = LiveTV.byNumber(n);
        if (ch) Live.open(ch); else if (n) toast('Nessun canale al numero ' + n);
      }, 1400);
      return true;
    }
    if (k === KEY.RED && Nav.current && Nav.current._ch) {
      var c = Nav.current._ch;
      toast(LiveTV.toggleFav(c) ? '★  ' + c.name + ' aggiunto ai preferiti' : c.name + ' tolto dai preferiti');
      this.refresh();
      return true;
    }
    if (!LiveTV.configured()) return false;
    if (k === KEY.GREEN || k === KEY.GUIDE) { Guide.open(Nav.current && Nav.current._ch); return true; }
    if (k === KEY.CH_UP || k === KEY.CH_DOWN || k === KEY.PRE_CH) {
      var last = LiveTV.last() || LiveTV.channels[0];
      if (k === KEY.PRE_CH) last = LiveTV.previous() || last;
      if (last) Live.open(last);
      return true;
    }
    return false;
  }
};

LiveTV.onChange(function (what) {
  if (!TvGuide.active()) return;
  if (what === 'channels') { Screens.map.home.load(true); return; }
  TvGuide.refresh();
});
