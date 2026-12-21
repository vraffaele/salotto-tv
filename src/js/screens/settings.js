/* Salotto — impostazioni: categorie a sinistra, pannello della categoria a destra. */
'use strict';

/* Il contenuto di ogni categoria è in settings-panels.js (SetPanels).
 * Telecomando: ▲▼ scorre le categorie e il pannello cambia subito; ▶ o OK entra nel pannello;
 * ◀ dal bordo sinistro (o Indietro) torna alle categorie; Indietro dalle categorie esce.
 * Lo scope di Nav è solo la colonna in cui ci si trova, quindi il fuoco non salta mai da solo. */
Screens.register('settings', {
  cat: null, items: {}, timer: null,

  show: function () {
    this.buildSide();
    this.select(this.cat || SetPanels[0].id, true);
    this.toSide();
  },
  hide: function () { this.close(); },
  leave: function () { this.close(); },
  close: function () {
    clearTimeout(this.timer); this.timer = null;
    Dropdown.close(true);
    this.stopPanel();
  },

  side: function () { return $('set-side'); },
  inPanel: function () { return Nav.scope === $('set-body'); },
  isOpen: function (id) { return Screens.top() === this && this.cat === id; },
  panel: function (id) { return SetPanels.filter(function (p) { return p.id === id; })[0]; },

  /* ---- colonna delle categorie ---- */
  buildSide: function () {
    var self = this, side = this.side(), group = null;
    side.innerHTML = '';
    this.items = {};
    SetPanels.forEach(function (p) {
      if (p.group !== group) { group = p.group; side.appendChild(h('div', 'cat-group', group)); }
      var el = h('div', 'cat focusable'), badge = h('span', 'cat-badge'), txt = h('div', 'cat-text');
      badge.style.background = p.color;
      badge.appendChild(SetKit.icon(p.icon));
      el.appendChild(badge);
      txt.appendChild(h('div', 'cat-name', p.title));
      var line = h('div', 'cat-line'), led = h('i', 'cat-led'), sum = h('span');
      line.appendChild(led); line.appendChild(sum);
      txt.appendChild(line);
      el.appendChild(txt);
      el._led = led; el._sum = sum;
      el._onFocus = function () { self.select(p.id); };
      side.appendChild(el);
      self.items[p.id] = el;
    });
    this.refreshSide();
  },
  /* riga di stato sotto ogni categoria: summary() → [stato, testo] */
  refreshSide: function () {
    var self = this;
    SetPanels.forEach(function (p) {
      var el = self.items[p.id], s = p.summary();
      if (!el) return;
      el._led.className = 'cat-led ' + s[0];
      el._sum.textContent = s[1];
    });
  },

  /* mostra una categoria; scorrendo in fretta si disegna solo quella su cui ci si ferma */
  select: function (id, now) {
    clearTimeout(this.timer); this.timer = null;
    if (id === this.cat && !now) return;
    var self = this;
    if (now) { this.open(id); return; }
    this.timer = setTimeout(function () { self.timer = null; self.open(id); }, 160);
  },
  open: function (id) {
    this.stopPanel();
    this.cat = id;
    for (var k in this.items) this.items[k].classList.toggle('selected', k === id);
    var p = this.panel(id);
    $('set-glow').style.background = 'radial-gradient(ellipse at 75% 0%, ' + p.color + ' 0%, transparent 62%)';
    var head = $('set-head');
    head.innerHTML = '';
    head.appendChild(h('div', 'set-h', p.title));
    head.appendChild(h('div', 'set-note', p.desc));
    var wrap = $('set-panel');
    wrap.classList.remove('in');
    void wrap.offsetWidth;   // riavvia l'animazione d'ingresso
    wrap.classList.add('in');
    this.draw();
    $('set-body').scrollTop = 0;
  },
  draw: function () {
    var body = $('set-body');
    body.innerHTML = '';
    this.panel(this.cat).render(body);
  },
  stopPanel: function () {
    var p = this.cat && this.panel(this.cat);
    if (p && p.stop) p.stop();
  },
  /* ridisegna il pannello aperto se è ancora quello; focusKey: riga su cui rimettere il fuoco */
  refresh: function (id, focusKey) {
    if (Screens.top() !== this) return;
    this.refreshSide();
    if (this.cat !== id) return;
    var body = $('set-body'), was = this.inPanel(), top = body.scrollTop;
    var k = focusKey || (was && Nav.current && Nav.current.getAttribute('data-k'));
    Dropdown.close(true);
    this.stopPanel();
    this.draw();
    if (!was) return;
    Nav.current = null;
    body.scrollTop = top;
    var f = k && body.querySelector('[data-k="' + k + '"]');
    if (f) Nav.focus(f); else Nav.first();
    if (!Nav.valid()) this.toSide();
  },

  /* ---- spostarsi tra le due colonne ---- */
  toSide: function () {
    Nav.blur();
    Nav.setScope(this.side());
    this.side().classList.add('active');
    Nav.focus(this.items[this.cat]);
  },
  toPanel: function () {
    var id = this.timer && Object.keys(this.items).filter(function (k) { return this.items[k] === Nav.current; }, this)[0];
    if (id) this.select(id, true);   // il pannello non è ancora comparso: aprilo ora
    var body = $('set-body');
    if (!body.querySelector('.focusable')) return;
    Nav.blur();
    this.side().classList.remove('active');
    Nav.setScope(body);
    Nav.first();
  },
  onKey: function (e) {
    if (Dropdown.onKey(e)) return true;
    if (Dropdown.isOpen()) return false;
    var k = e.keyCode, back = k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE;
    if (this.inPanel()) {
      if (back || (k === KEY.LEFT && Nav.valid() && !Nav.move('left'))) { this.toSide(); return true; }
      return k === KEY.LEFT;
    }
    if (k === KEY.RIGHT || k === KEY.ENTER) { this.toPanel(); return true; }
    return k === KEY.LEFT;
  }
});

function applyLite() { document.body.classList.toggle('lite', !!Store.get('lite', false)); }
