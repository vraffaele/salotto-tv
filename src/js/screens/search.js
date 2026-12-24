/* Salotto — schermata Cerca. */
'use strict';

/* ================= CERCA (tastiera interna, niente tastiera Samsung) ================= */
var KB_KEYS = 'abcdefghijklmnopqrstuvwxyz1234567890'.split('');

Screens.register('search', {
  q: '',
  build: function () {
    var self = this, grid = $('kb-grid');
    grid.innerHTML = '';
    KB_KEYS.forEach(function (ch) {
      var k = h('div', 'key focusable', ch.toUpperCase());
      k.setAttribute('data-k', 'key:' + ch);
      k._onEnter = function () { self.type(ch); };
      grid.appendChild(k);
    });
    var sp = h('div', 'key wide focusable', 'Spazio'); sp._onEnter = function () { self.type(' '); };
    var del = h('div', 'key wide focusable', '⌫  Cancella'); del._onEnter = function () { self.backspace(); };
    var clr = h('div', 'key wide focusable', 'Svuota'); clr._onEnter = function () { self.setQuery(''); };
    grid.appendChild(sp); grid.appendChild(del); grid.appendChild(clr);
    this.built = true;
  },
  show: function () {
    if (!this.built) this.build();
    this.renderQuery();
    if (!this.q && !this.suggested) this.suggest();
    Nav.focus($('kb-grid').firstChild);
  },
  onKey: function (e) {
    var k = e.keyCode;
    if (k === KEY.RED && Nav.valid() && Nav.current._query) { this.removeEntry(Nav.current); return true; }
    if (Nav.valid() && this.historyKey(k, Nav.current)) return true;
    // tastiera fisica / tasti numerici del telecomando
    if (k >= 48 && k <= 57) { this.type(String(k - 48)); return true; }
    if (k >= 65 && k <= 90 && !e.ctrlKey && !e.altKey) { this.type(String.fromCharCode(k + 32)); return true; }
    if (k === 32) { this.type(' '); return true; }
    if (k === KEY.BACKSPACE && this.q) { this.backspace(); return true; }
    return false;
  },
  type: function (ch) { if (this.q.length < 40) this.setQuery(this.q + ch); },
  backspace: function () { this.setQuery(this.q.slice(0, -1)); },
  setQuery: function (q) {
    var self = this;
    this.q = q;
    this.renderQuery();
    clearTimeout(this.t);
    this.t = setTimeout(function () {
      if (self.q.trim().length >= 2) self.run(self.q);
      else if (!self.q.trim()) self.suggest();
    }, 550);
  },
  renderQuery: function () {
    $('kb-text').textContent = this.q;
    $('kb-ph').style.display = this.q ? 'none' : '';
  },
  clearResults: function () {
    var inner = $('search-inner');
    inner.innerHTML = '';
    inner.classList.remove('slow');
    setTransform(inner, 'translate3d(0,0,0)');
    return inner;
  },
  addRow: function (inner, c, promise) {
    var row = makeRow(c.title, true);
    inner.appendChild(row);
    return promise.then(function (metas) {
      clearSkeleton(row);
      metas.slice(0, 40).forEach(function (m) {
        var card = titleCard(m);
        card._id = m.id;
        row._inner.appendChild(card);
      });
      if (!metas.length) removeEl(row);
      return row;
    }, function (e) { Log.error('ricerca', c.title, e.message); removeEl(row); return row; });
  },
  /* la voce a fuoco qui, anche mentre sopra è aperta una scheda */
  focusedEl: function () { return Screens.top() === this ? Nav.current : this.lastFocus; },
  /* sopra la riga a fuoco ne è comparsa o sparita una: la riga resta dov'era, senza scorrere */
  settle: function () {
    var inner = $('search-inner'), row = this.focusedEl();
    while (row && row.parentElement !== inner) row = row.parentElement;
    if (!row) return;
    inner.style.webkitTransition = inner.style.transition = 'none';
    setTransform(inner, 'translate3d(0,' + (-row.offsetTop) + 'px,0)');
    inner.offsetWidth;   // applica subito la posizione, prima di riaccendere l'animazione
    inner.style.webkitTransition = inner.style.transition = '';
  },

  /* ---------- ultime ricerche ---------- */
  addHistory: function (inner) {
    var self = this, list = SearchHistory.list();
    if (!list.length) return;
    var box = h('div', 'row sh'), items = h('div', 'sh-items'), foot = h('div', 'sh-foot');
    box.appendChild(h('div', 'row-title', 'Ultime ricerche'));
    list.forEach(function (q) {
      var el = h('div', 'sh-item focusable', q);
      el._query = q;
      el._onEnter = function () { self.again(q); };
      items.appendChild(el);
    });
    var clear = h('div', 'sh-clear focusable', 'Cancella tutto');
    clear._onEnter = function () { SearchHistory.clear(); self.dropHistory(box); };
    foot.appendChild(clear);
    var hint = h('div', 'sh-hint');
    hint.innerHTML = '<b>OK</b> cerca di nuovo &nbsp;·&nbsp; <span class="tn-key red"></span><b>Rosso</b> toglie la voce';
    foot.appendChild(hint);
    box.appendChild(items); box.appendChild(foot);
    inner.appendChild(box);
  },
  dropHistory: function (box) {
    removeEl(box);
    Nav.focus($('kb-grid').firstChild);
    setTransform($('search-inner'), 'translate3d(0,0,0)');
  },
  /* dalla seconda colonna Nav andrebbe in diagonale sulle locandine: a destra ci si ferma,
   * e dall'ultima fila in giù si passa sempre da "Cancella tutto" */
  historyKey: function (k, el) {
    var isClear = el.classList.contains('sh-clear'), items = el.parentElement;
    if (!isClear && !el._query) return false;
    if (k === KEY.RIGHT) return isClear || !el.nextElementSibling || el.nextElementSibling.offsetTop !== el.offsetTop;
    if (k !== KEY.DOWN || isClear || el.offsetTop !== items.lastElementChild.offsetTop) return false;
    items._last = el;   // tornando su si riprende da qui
    Nav.focus(items.parentElement.querySelector('.sh-clear'));
    return true;
  },
  removeEntry: function (el) {
    var items = el.parentElement, next = el.nextElementSibling || el.previousElementSibling;
    SearchHistory.remove(el._query);
    if (!next) { this.dropHistory(items.parentElement); return; }
    removeEl(el);
    Nav.focus(next);
  },
  /* rifà una ricerca della cronologia; il fuoco passa al primo risultato, se intanto non ci si sposta */
  again: function (q) {
    var key = $('kb-grid').firstChild;
    this.q = q;
    this.renderQuery();
    clearTimeout(this.t);
    Nav.focus(key);
    this.run(q, key);
  },

  /* prima di scrivere: ultime ricerche e suggerimenti dai cataloghi più popolari */
  suggest: function () {
    var self = this, inner = this.clearResults();
    this.suggested = true;
    this.token = {};
    $('search-status').textContent = 'Più visti del momento';
    this.addHistory(inner);
    var cats = Addons.homeCatalogs('movie').slice(0, 1).concat(Addons.homeCatalogs('series').slice(0, 1));
    cats.forEach(function (c) {
      self.addRow(inner, { title: c.title + ' · ' + typeLabel(c.type) }, Addons.catalog(c.addon, c.type, c.id));
    });
  },
  /* Ogni addon riempie la sua riga appena risponde. Dopo SLOW_MS le righe ancora vuote si nascondono,
   * così quelle già pronte salgono; chi risponde più tardi ricompare al suo posto. */
  SLOW_MS: 2500,
  run: function (q, from) {
    var self = this, token = {}, inner = this.clearResults(), status = $('search-status');
    this.token = token;
    q = q.trim();
    var cats = Addons.searchCatalogs(), pending = cats.length, slow = false, seen = {}, cinemeta = [];
    if (!cats.length) { status.textContent = 'Nessun addon installato supporta la ricerca.'; return; }

    function cards(el) { return [].slice.call(el.querySelectorAll('.card.focusable')); }
    /* via da Cinemeta i titoli (stesso id) già trovati da un altro addon; non dalla riga che si sta scorrendo */
    function dedupe() {
      cinemeta.forEach(function (row) {
        if (row.contains(self.focusedEl())) return;
        cards(row).forEach(function (c) { if (seen[c._id]) removeEl(c); });
        if (!cards(row).length) removeEl(row);
      });
    }
    function update() {
      var n = cards(inner).length, safe = q.replace(/[<>&]/g, '');
      var text = n + (n === 1 ? ' risultato' : ' risultati') + ' per “' + safe + '”';
      if (!pending) status.innerHTML = n ? text : 'Nessun risultato per “' + safe + '”';
      else status.innerHTML = DOTS + (slow && n ? text + ', aspetto gli addon più lenti…' : 'Cerco “' + safe + '”…');
      inner.classList.toggle('slow', slow && n > 0);
      self.settle();
      // dalla cronologia: si va al primo risultato, quando sopra non c'è più niente da aspettare
      var first = cards(inner)[0];
      if (from && first && (slow || inner.firstElementChild.classList.contains('ready'))) {
        if (Screens.top() === self && Nav.current === from) Nav.focus(first);
        from = null;
      }
    }
    update();
    setTimeout(function () { slow = true; if (self.token === token) update(); }, this.SLOW_MS);

    cats.forEach(function (c) {
      self.addRow(inner, c, Addons.catalog(c.addon, c.type, c.id, 'search=' + encodeURIComponent(q)).then(function (ms) {
        return self.token === token ? ms : [];
      })).then(function (row) {
        if (self.token !== token) return;
        pending--;
        row.classList.add('ready');
        cards(row).forEach(function (card) {
          var open = card._onEnter;
          // si salva solo ora: mentre si scrive partono anche ricerche con parole a metà
          card._onEnter = function () { SearchHistory.add(q); open(); };
          if (!isCinemeta(c.addon)) seen[card._id] = true;
        });
        if (isCinemeta(c.addon)) cinemeta.push(row);
        dedupe();
        update();
      });
    });
  }
});
