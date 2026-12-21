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
    setTransform(inner, 'translate3d(0,0,0)');
    return inner;
  },
  addRow: function (inner, title, promise) {
    var row = makeRow(title, true);
    inner.appendChild(row);
    return promise.then(function (metas) {
      clearSkeleton(row);
      if (!metas.length) { if (row.parentNode) row.parentNode.removeChild(row); return 0; }
      metas.slice(0, 40).forEach(function (m) {
        row._inner.appendChild(makeCard({ name: m.name, poster: m.poster || artFor(m).poster }, function () {
          Screens.push('detail', { type: m.type, id: m.id, preview: m });
        }));
      });
      return metas.length;
    }, function (e) { Log.error('ricerca', title, e.message); if (row.parentNode) row.parentNode.removeChild(row); return 0; });
  },
  /* prima di scrivere: suggerimenti dai cataloghi più popolari */
  suggest: function () {
    var self = this, inner = this.clearResults();
    this.suggested = true;
    this.token = {};
    $('search-status').textContent = 'Più visti del momento';
    var picks = [], cats = Addons.homeCatalogs('movie').slice(0, 1).concat(Addons.homeCatalogs('series').slice(0, 1));
    cats.forEach(function (c) {
      picks.push(self.addRow(inner, c.title + ' · ' + typeLabel(c.type), Addons.catalog(c.addon, c.type, c.id).then(function (ms) {
        ms.forEach(function (m) { m.type = m.type || c.type; }); return ms;
      })));
    });
  },
  run: function (q) {
    var self = this, token = {}, inner = this.clearResults(), status = $('search-status');
    this.token = token;
    q = q.trim();
    var cats = Addons.searchCatalogs(), found = 0, pending = cats.length;
    if (!cats.length) { status.textContent = 'Nessun addon installato supporta la ricerca.'; return; }
    status.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> Cerco “' + q.replace(/[<>&]/g, '') + '”…';
    cats.forEach(function (c) {
      self.addRow(inner, c.title, Addons.catalog(c.addon, c.type, c.id, 'search=' + encodeURIComponent(q)).then(function (ms) {
        if (self.token !== token) return [];
        ms.forEach(function (m) { m.type = m.type || c.type; }); return ms;
      })).then(function (n) {
        if (self.token !== token) return;
        found += n;
        if (--pending === 0) status.textContent = found ? found + (found === 1 ? ' risultato' : ' risultati') + ' per “' + q + '”' : 'Nessun risultato per “' + q + '”';
      });
    });
  }
});
