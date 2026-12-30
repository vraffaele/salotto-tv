/* Salotto — guida TV a griglia: canali in verticale, orari in orizzontale. */
'use strict';

/* Sta sopra la schermata da cui la si apre (sezione TV o player), che resta com'è: in diretta il canale continua.
 * Finché è aperta tutti i tasti passano da qui (vedi main.js); non usa Nav, perché con programmi di durata
 * diversa bisogna tenere l'orario passando da un canale all'altro.
 * Per non rallentare il TV si disegnano solo le righe visibili e la parte di orario visibile. */
var Guide = {
  ROW: 92, VISIBLE: 6, PX: 10 / 60000, SPAN: 150 * 60000,   // 10 px al minuto, due ore e mezza sullo schermo
  isOpen: false, chans: [], rows: {}, row: 0, top: 0, time: 0, start: 0, range: null, detail: null, dial: '',

  open: function (ch) {
    if (this.isOpen) return;
    if (!LiveTV.channels.length) { toast('Aggiungi prima una playlist di canali'); return; }
    var self = this;
    this.isOpen = true;
    this.chans = LiveTV.channels;
    this.row = Math.max(0, this.chans.indexOf(ch || LiveTV.last()));
    this.top = 0;
    this.measure();
    this.time = Date.now();
    this.start = EpgGrid.floor(this.time);
    $('guide').classList.add('show');
    document.body.classList.add('guide-on');
    this.redraw();
    LiveTV.loadEpg();
    this.timer = setInterval(function () { self.tick(); }, 30000);
  },
  close: function () {
    if (!this.isOpen) return;
    this.isOpen = false;
    clearInterval(this.timer); clearTimeout(this.dialTimer);
    this.dial = ''; $('gd-dial').classList.remove('show');
    this.closeDetail();
    $('guide').classList.remove('show');
    document.body.classList.remove('guide-on');
    $('gd-rows').innerHTML = '';
    this.rows = {}; this.cache = {};
  },

  /* ---- dati ---- */
  measure: function () { this.cache = {}; this.range = EpgGrid.range(Date.now(), LiveTV.epgHorizon()); },
  cells: function (i) {
    var c = this.chans[i];
    return this.cache[c.uid] || (this.cache[c.uid] = EpgGrid.cells(LiveTV.epg[c.uid], this.range.from, this.range.to));
  },
  channel: function () { return this.chans[this.row]; },
  cell: function () { var l = this.cells(this.row); return l[EpgGrid.indexAt(l, this.time)]; },
  onAir: function (c) { var now = Date.now(); return c.s <= now && c.e > now; },

  /* ---- disegno ---- */
  redraw: function () {   // tutto da capo: è cambiato l'orario visibile o la guida
    $('gd-rows').innerHTML = '';
    this.rows = {};
    this.ruler();
    this.update();
  },
  update: function () {
    var view = EpgGrid.view(this.start, this.SPAN, this.cell(), this.range);
    if (view !== this.start) { this.start = view; this.redraw(); return; }
    if (this.row < this.top + 1) this.top = this.row - 1;
    if (this.row > this.top + this.VISIBLE - 2) this.top = this.row - this.VISIBLE + 2;
    this.top = Math.max(0, Math.min(this.top, this.chans.length - this.VISIBLE));
    var box = $('gd-rows'), i;
    for (i in this.rows) if (+i < this.top - 1 || +i > this.top + this.VISIBLE) { removeEl(this.rows[i]); delete this.rows[i]; }
    for (i = Math.max(0, this.top - 1); i <= this.top + this.VISIBLE && i < this.chans.length; i++) {
      if (!this.rows[i]) box.appendChild(this.rows[i] = this.drawRow(i));
    }
    setTransform(box, 'translate3d(0,' + (-this.top * this.ROW) + 'px,0)');
    this.mark();
    this.info();
  },
  x: function (t) { return Math.round((t - this.start) * this.PX); },
  drawRow: function (i) {
    var self = this, c = this.chans[i], row = h('div', 'gd-row'), end = this.start + this.SPAN, now = Date.now();
    row.style.top = i * this.ROW + 'px';
    var head = h('div', 'gd-ch');
    head.appendChild(h('div', 'gd-num', String(c.chno)));
    var logo = h('div', 'gd-logo');
    if (c.logo) logo.appendChild(Lazy.img(c.logo));
    logo.appendChild(h('div', 'gd-name', c.name));
    head.appendChild(logo);
    head.appendChild(h('div', 'gd-star', LiveTV.isFav(c) ? '★' : ''));
    row.appendChild(head);
    var line = h('div', 'gd-line');
    row._cells = [];
    this.cells(i).forEach(function (cell) {
      if (cell.e <= self.start || cell.s >= end) return;
      var x = Math.max(0, self.x(cell.s)), w = Math.min(self.x(end), self.x(cell.e)) - x;
      var el = h('div', 'gd-cell' + (cell.p ? '' : ' empty') + (cell.e <= now ? ' past' : self.onAir(cell) ? ' now' : ''));
      el.style.left = x + 'px';
      el.style.width = Math.max(4, w - 6) + 'px';
      if (w > 60) {
        el.appendChild(h('div', 'gd-t', (cell.s < self.start ? '◂ ' : '') + (cell.p ? cell.p.t : 'Nessuna informazione')));
        if (cell.p && w > 130) el.appendChild(h('div', 'gd-h', clockText(new Date(cell.p.s)) + ' – ' + clockText(new Date(cell.p.e))));
      }
      el._cell = cell;
      row._cells.push(el);
      line.appendChild(el);
    });
    row.appendChild(line);
    return row;
  },
  mark: function () {
    var cur = this.cell(), row = this.rows[this.row], found = null;
    if (this.sel) this.sel.classList.remove('focused');
    if (this.head) this.head.classList.remove('on');
    row._cells.forEach(function (el) { if (el._cell === cur) found = el; });
    if (found) found.classList.add('focused');
    this.sel = found;
    this.head = row.firstChild;
    this.head.classList.add('on');
  },
  ruler: function () {
    var box = $('gd-ruler'), now = Date.now(), last = '';
    box.innerHTML = '';
    for (var t = this.start; t < this.start + this.SPAN; t += EpgGrid.STEP) {
      var el = h('div', 'gd-tick', clockText(new Date(t))), day = EpgGrid.day(t, now);
      if (day !== last) el.insertBefore(h('span', 'gd-day', day), el.firstChild);
      last = day;
      el.style.left = this.x(t) + 'px';
      box.appendChild(el);
    }
    this.nowLine();
  },
  nowLine: function () {
    var x = this.x(Date.now()), el = $('gd-now');
    el.style.display = x >= 0 && x <= this.x(this.start + this.SPAN) ? 'block' : 'none';
    setTransform(el, 'translate3d(' + x + 'px,0,0)');
    $('gd-clock').textContent = clockText();
  },
  info: function () {
    var c = this.channel(), cell = this.cell(), p = cell.p, now = Date.now();
    $('gd-kicker').textContent = c.chno + '  ·  ' + c.name + (LiveTV.isFav(c) ? '  ★' : '');
    $('gd-title').textContent = p ? p.t : c.name;
    $('gd-when').textContent = p ? this.when(p, now) : '';
    $('gd-desc').textContent = p ? (p.st ? p.st + ' — ' : '') + p.d : TvGuide.noGuideText().replace(/ Premi OK.*$/, '').replace('sul programma in onda', 'sui programmi');
    $('gd-ok').textContent = !p || this.onAir(cell) ? 'guarda' : 'dettagli';
  },
  when: function (p, now) {
    var t = EpgGrid.day(p.s, now) + ', ' + clockText(new Date(p.s)) + ' – ' + clockText(new Date(p.e)) + '  ·  ' + EpgGrid.length(p.e - p.s) + '  ·  ';
    return t + (p.s > now ? 'tra ' + EpgGrid.length(p.s - now) : p.e > now ? 'in onda, mancano ' + EpgGrid.length(p.e - now) : 'già finito');
  },

  /* ogni mezzo minuto: linea di adesso, programmi finiti e iniziati */
  tick: function () {
    if (document.hidden) return;
    var range = EpgGrid.range(Date.now(), LiveTV.epgHorizon());
    if (range.from !== this.range.from || range.to !== this.range.to) this.measure();
    this.redraw();
  },
  /* guida o canali cambiati mentre è aperta */
  changed: function (what) {
    if (!this.isOpen) return;
    if (!LiveTV.channels.length) { this.close(); return; }
    if (what === 'channels') {
      var key = LiveTV.favKey(this.channel()), found = LiveTV.findByKey(key);
      this.chans = LiveTV.channels;
      this.row = found ? this.chans.indexOf(found) : Math.min(this.row, this.chans.length - 1);
    }
    this.measure();
    this.redraw();
  },

  /* ---- spostamenti ---- */
  moveRow: function (n) {
    var to = Math.max(0, Math.min(this.chans.length - 1, this.row + n));
    if (to === this.row) return;
    this.row = to;
    this.update();
  },
  moveCell: function (n) {
    var l = this.cells(this.row), to = l[EpgGrid.indexAt(l, this.time) + n];
    if (!to) return;
    this.time = EpgGrid.anchor(to, Date.now());
    this.update();
  },
  goTo: function (t) {
    if (t >= this.range.to) { toast('La guida non arriva ancora a quell\'ora'); return; }
    this.time = t;
    // anche se il programma si vede già, l'orario chiesto va all'inizio della griglia
    this.start = Math.max(this.range.from, Math.min(EpgGrid.floor(t), this.range.to - this.SPAN));
    this.redraw();
  },
  goNow: function () { this.goTo(Date.now()); },
  goPrime: function () { this.goTo(EpgGrid.prime(Date.now())); },

  /* ---- scelta ---- */
  enter: function () {
    var cell = this.cell();
    if (!cell.p || this.onAir(cell)) this.watch(); else this.openDetail(cell.p);
  },
  watch: function () {
    var c = this.channel(), s = Screens.top();
    this.close();
    if (s && s.name === 'player' && c === Live.ch) { Live.closeList(true); Live.banner(c); return; }
    Live.closeList(true);
    Live.open(c);
  },
  openDetail: function (p) {
    var now = Date.now(), c = this.channel();
    this.detail = p;
    $('gd-d-kicker').textContent = c.chno + '  ·  ' + c.name;
    $('gd-d-title').textContent = p.t;
    $('gd-d-when').textContent = this.when(p, now);
    $('gd-d-desc').textContent = (p.st ? p.st + '\n' : '') + (p.d || 'La guida non dice altro su questo programma.');
    $('gd-detail').classList.add('show');
    this.pick(0);
  },
  closeDetail: function () { this.detail = null; $('gd-detail').classList.remove('show'); },
  pick: function (i) {
    this.btn = i;
    $('gd-d-close').classList.toggle('focused', i === 0);
    $('gd-d-watch').classList.toggle('focused', i === 1);
  },

  press: function (d) {
    var self = this, el = $('gd-dial');
    this.dial = (this.dial + d).slice(0, 4);
    el.textContent = this.dial;
    el.classList.add('show');
    clearTimeout(this.dialTimer);
    this.dialTimer = setTimeout(function () { self.commit(); }, 1400);
  },
  commit: function () {
    var n = +this.dial, ch = LiveTV.byNumber(n);
    clearTimeout(this.dialTimer);
    this.dial = ''; $('gd-dial').classList.remove('show');
    if (ch) this.moveRow(this.chans.indexOf(ch) - this.row); else if (n) toast('Nessun canale al numero ' + n);
  },

  /* tutti i tasti passano di qui mentre è aperta; true = gestito */
  onKey: function (e) {
    if (!this.isOpen) return false;
    var k = e.keyCode;
    if (this.detail) {
      if (isBackKey(k)) this.closeDetail();
      else if (k === KEY.LEFT) this.pick(0);
      else if (k === KEY.RIGHT) this.pick(1);
      else if (k === KEY.ENTER) { if (this.btn) this.watch(); else this.closeDetail(); }
      return true;
    }
    if (k >= 48 && k <= 57) { this.press(String(k - 48)); return true; }
    if (this.dial && (k === KEY.ENTER || isBackKey(k))) {
      if (k !== KEY.ENTER) this.dial = '';
      this.commit();
      return true;
    }
    switch (k) {
      case KEY.UP: this.moveRow(-1); break;
      case KEY.DOWN: this.moveRow(1); break;
      case KEY.CH_UP: this.moveRow(1 - this.VISIBLE); break;
      case KEY.CH_DOWN: this.moveRow(this.VISIBLE - 1); break;
      case KEY.LEFT: this.moveCell(-1); break;
      case KEY.RIGHT: this.moveCell(1); break;
      case KEY.ENTER: this.enter(); break;
      case KEY.GREEN: this.goNow(); break;
      case KEY.YELLOW: this.goPrime(); break;
      // sui telecomandi senza tasti colorati: da "adesso" alla prima serata e ritorno
      case KEY.PLAYPAUSE: case KEY.PLAY: case KEY.PAUSE:
        if (this.onAir(this.cell())) this.goPrime(); else this.goNow();
        break;
      case KEY.RED:
        toast(LiveTV.toggleFav(this.channel()) ? '★  ' + this.channel().name + ' aggiunto ai preferiti' : this.channel().name + ' tolto dai preferiti');
        this.redraw();
        break;
      default: if (isBackKey(k) || k === KEY.GUIDE) this.close();
    }
    return true;
  }
};

LiveTV.onChange(function (what) { Guide.changed(what); });
$('tab-guide')._onEnter = function () { Guide.open(); };
