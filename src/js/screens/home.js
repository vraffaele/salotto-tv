/* Salotto — schermata Home. */
'use strict';

/* ================= HOME ================= */
var SECTION_INFO = {
  all: { kicker: '', empty: 'Nessun catalogo disponibile. Vai in Impostazioni per accedere a Stremio o aggiungere addon.' },
  movie: { kicker: 'Film', empty: 'Nessun addon installato ha cataloghi di film.' },
  series: { kicker: 'Serie TV', empty: 'Nessun addon installato ha cataloghi di serie.' },
  tv: { kicker: 'TV', empty: '' }
};

Screens.register('home', {
  version: -1, section: 'all',
  show: function () { this.load(); },
  resume: function () {
    if (this.version !== Addons.version) { this.load(); return; }
    var lf = this.lastFocus, wasCont = lf && this.contRow && this.contRow.contains(lf);
    this.refreshContinue();
    if (wasCont && this.contRow) Nav.focus(this.contRow._inner.firstChild);
  },
  onKey: function (e) { if (e.keyCode >= 37 && e.keyCode <= 40) this.userMoved = true; return false; },
  focusFirstRow: function () {
    if (this.userMoved || Screens.top() !== this) return;
    var c = $('home-inner').querySelector('.card.focusable');
    if (c) Nav.focus(c);
  },
  setSection: function (sec) {
    if (sec === this.section) {   // già qui: scendi ai contenuti
      var c = $('home-inner').querySelector('.card.focusable');
      if (c) Nav.focus(c);
      return;
    }
    this.section = sec;
    this.markTabs();
    this.load(true);
  },
  markTabs: function () {
    var tiles = $('section-tabs').querySelectorAll('.tile'), sel = null, self = this;
    for (var i = 0; i < tiles.length; i++) {
      var on = tiles[i].getAttribute('data-section') === self.section;
      tiles[i].classList.toggle('selected', on);
      if (on) sel = tiles[i];
    }
    var ink = $('tile-ink');
    if (sel) {
      ink.style.width = (sel.offsetWidth - 40) + 'px';
      setTransform(ink, 'translate3d(' + (sel.offsetLeft + 20) + 'px,0,0)');
    }
  },
  load: function (keepFocus) {
    var self = this, inner = $('home-inner'), sec = this.section;
    this.version = Addons.version;
    this.userMoved = !!keepFocus;   // cambiando sezione il fuoco resta sulla tile
    this.heroSet = false;
    this.loadToken = {};
    var token = this.loadToken;
    inner.innerHTML = '';
    setTransform(inner, 'translate3d(0,0,0)');
    $('home-rows').scrollTop = 0;
    this.contRow = null;
    this.markTabs();
    if (sec === 'tv') { this.showTvPlaceholder(); }
    this.refreshContinue();
    this.loadRefract(token);
    var cats = Addons.homeCatalogs(sec);
    if (!cats.length) {
      if (sec !== 'tv') {
        inner.appendChild(h('div', 'empty', SECTION_INFO[sec].empty));
        Hero.render({ name: SECTION_INFO[sec].kicker || 'Salotto', kicker: '', description: '' });
      }
      Splash.done();
      if (!keepFocus) Nav.first();
      return;
    }
    var pending = cats.length;
    cats.forEach(function (c) {
      var row = makeRow(c.title, true);
      inner.appendChild(row);
      Addons.catalog(c.addon, c.type, c.id).then(function (metas) {
        if (self.loadToken !== token) return;
        clearSkeleton(row);
        if (!metas.length) { row.parentNode.removeChild(row); return; }
        metas.slice(0, 40).forEach(function (m) {
          m.type = m.type || c.type;
          var card = makeCard({ name: m.name, poster: m.poster || artFor(m).poster }, function () {
            Screens.push('detail', { type: m.type, id: m.id, preview: m });
          });
          card._onFocus = function () { Hero.show(m); };
          row._inner.appendChild(card);
        });
        if (!self.heroSet) { self.heroSet = true; Hero.render(metas[0]); }
        self.focusFirstRow();
        Splash.done();
      }, function (e) {
        Log.error('catalogo', c.title, e.message);
        if (row.parentNode) row.parentNode.removeChild(row);
      }).then(function () {
        if (self.loadToken !== token) return;
        if (--pending === 0) {
          Splash.done();
          if (!inner.querySelector('.card.focusable')) {
            inner.appendChild(h('div', 'empty', 'Non riesco a caricare i cataloghi. Controlla la connessione o gli addon in Impostazioni.'));
            if (!keepFocus) Nav.first();
          }
        }
      });
    });
  },
  /* Righe dal profilo Refract (se collegato): Up Next e Watchlist, subito dopo "Continua a guardare" */
  loadRefract: function (token) {
    var self = this, sec = this.section, inner = $('home-inner');
    if (sec === 'tv' || !Refract.enabled()) return;
    function addRow(title, load, toCard) {
      var row = makeRow(title, true);
      row.classList.add('refract');
      inner.appendChild(row);
      load().then(function (items) {
        if (self.loadToken !== token) return;
        items = items.filter(function (it) { return sec === 'all' || it.type === sec; });
        if (!items.length) { if (row.parentNode) row.parentNode.removeChild(row); return; }
        clearSkeleton(row);
        items.forEach(function (it) { row._inner.appendChild(toCard(it)); });
        self.focusFirstRow();
      }, function (e) {
        Log.error('refract', title, e.message);
        if (row.parentNode) row.parentNode.removeChild(row);
      });
    }
    if (sec === 'all' || sec === 'series') {
      addRow('Up Next · Refract', function () { return Refract.upNext(); }, function (it) {
        var poster = artFor({ id: it.id }).poster;
        var card = makeCard({ name: it.name, poster: poster, badge: it.label }, function () {
          Screens.push('detail', { type: 'series', id: it.id, preview: { name: it.name, poster: poster } });
        });
        card._onFocus = function () {
          Hero.show({
            id: it.id, type: 'series', name: it.name, poster: poster,
            kicker: 'Up Next · ' + it.label + (it.episodeName ? ' · ' + it.episodeName : ''),
            extraChip: it.remaining > 1 ? it.remaining + ' episodi da vedere' : null,
            description: ''
          });
        };
        return card;
      });
    }
    addRow('Watchlist · Refract', function () { return Refract.watchlist(); }, function (it) {
      var poster = artFor({ id: it.id }).poster;
      var card = makeCard({ name: it.name, poster: poster }, function () {
        Screens.push('detail', { type: it.type, id: it.id, preview: { name: it.name, poster: poster } });
      });
      card._onFocus = function () {
        Hero.show({ id: it.id, type: it.type, name: it.name, poster: poster, kicker: 'Nella tua Watchlist', description: '' });
      };
      return card;
    });
  },
  showTvPlaceholder: function () {
    var box = h('div', 'tv-soon');
    box.appendChild(h('div', 'tv-soon-icon'));
    box.appendChild(h('div', 'tv-soon-text', 'Ci stiamo lavorando: qui arriveranno i canali, la guida TV e lo zapping col telecomando.'));
    $('home-inner').appendChild(box);
    Hero.render({ name: 'TV in diretta', kicker: 'In arrivo', description: 'Canali live, guida dei programmi e zapping veloce: è la prossima cosa che costruiamo per Salotto.' });
  },
  refreshContinue: function () {
    var inner = $('home-inner'), sec = this.section;
    var list = sec === 'tv' ? [] : Progress.continueList().filter(function (e) { return sec === 'all' || e.type === sec; });
    var hadFocus = this.contRow && Nav.current && this.contRow.contains(Nav.current);
    if (this.contRow && this.contRow.parentNode) this.contRow.parentNode.removeChild(this.contRow);
    this.contRow = null;
    if (!list.length) { if (hadFocus) Nav.first(); return; }
    var row = makeRow('Continua a guardare');
    row.classList.add('continue');
    list.forEach(function (e) {
      var left = e.duration ? Math.max(1, Math.round((e.duration - e.time) / 60)) : 0;
      var card = makeCard({
        name: e.name, poster: e.poster, badge: e.label || null,
        progress: e.finished ? 0 : (e.duration ? e.time / e.duration : 0)
      }, function () {
        Screens.push('detail', { type: e.type, id: e.metaId, preview: { name: e.name, poster: e.poster, background: e.background, logo: e.logo } });
      });
      card._onFocus = function () {
        Hero.show({
          id: e.metaId, type: e.type, name: e.name, poster: e.poster, background: e.background, logo: e.logo,
          kicker: 'Continua a guardare' + (e.label ? ' · ' + e.label : ''),
          extraChip: e.finished ? 'Episodio successivo' : (left ? 'Mancano ' + left + ' min' : null),
          description: e.description || ''
        });
      };
      row._inner.appendChild(card);
    });
    inner.insertBefore(row, inner.firstChild);
    this.contRow = row;
    if (hadFocus) Nav.focus(row._inner.firstChild);
    else if (Screens.top() === this && Nav.valid()) ensureVisible(Nav.current);  // riallinea le righe
  }
});
(function () {
  var tiles = $('section-tabs').querySelectorAll('.tile');
  for (var i = 0; i < tiles.length; i++) (function (t) {
    t._onEnter = function () { Screens.map.home.setSection(t.getAttribute('data-section')); };
  })(tiles[i]);
})();
$('tab-search')._onEnter = function () { Screens.push('search'); };
$('tab-settings')._onEnter = function () { Screens.push('settings'); };
