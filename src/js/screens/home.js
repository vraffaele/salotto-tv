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
    this.paintSofa();
    if (this.group !== People.state() && this.section !== 'tv') {   // sul divano c'è altra gente
      this.load($('section-tabs').parentNode.contains(this.lastFocus));
      return;
    }
    if (this.section === 'tv') { TvGuide.refresh(); return; }
    var lf = this.lastFocus, wasCont = lf && this.contRow && this.contRow.contains(lf);
    this.refreshContinue();
    if (wasCont && this.contRow) Nav.focus(this.contRow._inner.firstChild);
    if (!this.libRow || !this.libRow.contains(lf)) this.fillLibrary();   // un titolo appena iniziato è passato in "Continua"
    this.syncLibrary();
  },
  /* La Home era già aperta: se su Stremio è cambiato qualcosa aggiorna le righe */
  syncLibrary: function () {
    var self = this, token = this.loadToken;
    if (this.section === 'tv') return;
    Library.refresh().then(function (changed) {
      if (!changed || self.loadToken !== token || Screens.top() !== self) return;
      self.refreshContinue();
      if (!self.libRow || !self.libRow.contains(Nav.current)) self.fillLibrary();
    }, function (e) { Log.error('libreria', e.message); });
  },
  onKey: function (e) {
    if (e.keyCode >= 37 && e.keyCode <= 40) this.userMoved = true;
    if (this.section === 'tv' && TvGuide.onKey(e)) return true;
    if (e.keyCode === KEY.GREEN) { Screens.push('sofa'); return true; }
    if (e.keyCode === KEY.YELLOW) { Screens.push('tonight'); return true; }
    return false;
  },
  /* il divano nella barra in basso, con chi è seduto */
  paintSofa: function () {
    var seats = People.seats(), unnamed = seats.length === 1 && !seats[0].name;
    $('hb-sofa-art').innerHTML = SofaArt.mini(seats);
    $('hb-sofa-l').textContent = unnamed ? 'Chi c\'è sul divano?' : People.names(seats.map(function (p) { return { name: People.nameOf(p) }; }));
    Mood.paint($('home-mood'));
  },
  focusFirstRow: function () {
    if (!this.userMoved && Screens.top() === this) this.focusFirstCard();
  },
  focusFirstCard: function () {
    var c = $('home-inner').querySelector('.card.focusable');
    if (c) Nav.focus(c);
  },
  setSection: function (sec) {
    if (sec === this.section) { this.focusFirstCard(); return; }   // già qui: scendi ai contenuti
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
    this.group = People.state();
    this.paintSofa();
    this.userMoved = !!keepFocus;   // cambiando sezione il fuoco resta sulla tile
    this.heroSet = false;
    this.loadToken = {};
    var token = this.loadToken;
    inner.innerHTML = '';
    setTransform(inner, 'translate3d(0,0,0)');
    $('home-rows').scrollTop = 0;
    this.contRow = null; this.libRow = null; this.refractIds = null;
    this.markTabs();
    $('screen-home').classList.toggle('tv-mode', sec === 'tv');
    $('screen-home').classList.toggle('has-guide', sec === 'tv' && LiveTV.configured());   // "Guida TV" al posto di "Stasera"
    if (sec === 'tv') TvGuide.render(inner, token, keepFocus);
    this.refreshContinue();
    this.loadRefract(token);
    this.loadLibrary(token);
    var cats = Addons.homeCatalogs(sec);
    if (!cats.length) {
      if (sec !== 'tv') {
        inner.appendChild(h('div', 'empty', SECTION_INFO[sec].empty));
        Hero.render({ name: SECTION_INFO[sec].kicker || 'Salotto', kicker: '', description: '' });
        Splash.done();
        if (!keepFocus) Nav.first();
      }
      return;
    }
    var pending = cats.length;
    cats.forEach(function (c) {
      var row = makeRow(c.title, true);
      inner.appendChild(row);
      Addons.catalog(c.addon, c.type, c.id).then(function (metas) {
        if (self.loadToken !== token) return;
        clearSkeleton(row);
        if (!metas.length) { removeEl(row); return; }
        metas.slice(0, 40).forEach(function (m) {
          var card = titleCard(m);
          card._onFocus = function () { Hero.show(m); };
          row._inner.appendChild(card);
        });
        if (!self.heroSet && sec !== 'tv') { self.heroSet = true; Hero.render(metas[0]); }
        self.focusFirstRow();
        Splash.done();
      }, function (e) {
        Log.error('catalogo', c.title, e.message);
        removeEl(row);
      }).then(function () {
        if (self.loadToken !== token) return;
        if (--pending === 0) {
          Splash.done();
          if (sec !== 'tv' && !inner.querySelector('.card.focusable')) {
            inner.appendChild(h('div', 'empty', 'Non riesco a caricare i cataloghi. Controlla la connessione o gli addon in Impostazioni.'));
            if (!keepFocus) Nav.first();
          }
        }
      });
    });
  },
  /* "La mia libreria" di Stremio. Ogni titolo compare una volta sola: chi è già in "Continua a guardare"
   * o nelle righe di Refract qui non si ripete, quindi si aspettano (poco) anche quelle. */
  loadLibrary: function (token) {
    var self = this;
    if (this.section === 'tv' || !Store.get('authKey', null)) return;
    var row = this.libRow = makeRow('La mia libreria', true), known = Library.loaded();
    $('home-inner').appendChild(row);
    var pull = Library.refresh().then(function (changed) {
      if (changed && self.loadToken === token) self.refreshContinue();
    });
    function ids(p) { return withTimeout(p, 4000, 'refract').then(function (l) { return l.map(function (x) { return x.id; }); }, function () { return []; }); }
    Promise.all([
      withTimeout(pull, known ? 4000 : 16000, 'libreria').then(null, function (e) { Log.error('libreria', e.message); }),
      Refract.active() ? ids(Refract.upNext()) : [], Refract.active() ? ids(Refract.watchlist()) : []
    ]).then(function (r) {
      if (self.loadToken !== token) return;
      self.refractIds = r[1].concat(r[2]);
      self.fillLibrary();
      if (self.libRow) self.focusFirstRow();
    });
  },
  fillLibrary: function () {
    if (!this.libRow || !this.refractIds) return;   // non c'è, o sta ancora caricando
    var row = this.libRow, taken = this.refractIds.concat(Progress.continueList().map(function (e) { return e.metaId; }));
    var list = Library.saved(this.section).filter(function (it) { return taken.indexOf(it.id) < 0; }).slice(0, 40);
    if (!list.length) { removeEl(row); this.libRow = null; return; }
    row._inner.innerHTML = '';
    list.forEach(function (it) {
      var card = titleCard(it);
      card._onFocus = function () {
        Hero.show({ id: it.id, type: it.type, name: it.name, poster: it.poster, kicker: 'Nella tua libreria', description: '' });
      };
      row._inner.appendChild(card);
    });
  },
  /* Righe dal profilo Refract (se collegato): Up Next e Watchlist, subito dopo "Continua a guardare" */
  loadRefract: function (token) {
    var self = this, sec = this.section, inner = $('home-inner');
    if (sec === 'tv' || !Refract.active()) return;
    function addRow(title, load, toCard) {
      var row = makeRow(title, true);
      row.classList.add('refract');
      inner.appendChild(row);
      load().then(function (items) {
        if (self.loadToken !== token) return;
        items = items.filter(function (it) { return sec === 'all' || it.type === sec; });
        if (!items.length) { removeEl(row); return; }
        clearSkeleton(row);
        items.forEach(function (it) {
          var card = toCard(it);
          card._id = it.id;
          row._inner.appendChild(card);
        });
        self.pruneRefract();
        self.focusFirstRow();
      }, function (e) {
        Log.error('refract', title, e.message);
        removeEl(row);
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
  /* Dalle righe di Refract toglie i titoli già in "Continua a guardare", dove c'è l'episodio giusto;
   * non quello su cui si è, per non spostare il fuoco */
  pruneRefract: function () {
    var cont = Progress.continueList().map(function (e) { return e.metaId; });
    var cards = $('home-inner').querySelectorAll('.row.refract .card.focusable');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], inner = c.parentNode;
      if (cont.indexOf(c._id) < 0 || c === Nav.current || c === this.lastFocus) continue;
      inner.removeChild(c);
      if (!inner.firstChild) removeEl(inner.parentNode.parentNode);
    }
  },
  refreshContinue: function () {
    this.pruneRefract();
    var inner = $('home-inner'), sec = this.section;
    var list = sec === 'tv' ? [] : Progress.continueList().filter(function (e) { return sec === 'all' || e.type === sec; });
    var hadFocus = this.contRow && Nav.current && this.contRow.contains(Nav.current), was = hadFocus && Nav.current._id, again = null;
    removeEl(this.contRow);
    this.contRow = null;
    if (!list.length) { if (hadFocus) Nav.first(); return; }
    var row = makeRow('Continua a guardare');
    row.classList.add('continue');
    var others = Together.followers();
    list.forEach(function (e) {
      var left = e.duration ? Math.max(1, Math.round((e.duration - e.time) / 60)) : 0;
      var label = e.next ? e.next.label : e.label;   // e.next: cambiato segnando gli episodi a mano
      var chip = e.next && e.next.state === 'wait' ? 'In attesa di nuovi episodi' : e.next && !(e.time && !e.finished) ? 'Da guardare' :
        e.finished ? 'Episodio successivo' : (left ? 'Mancano ' + left + ' min' : null);
      var card = makeCard({
        name: e.name, poster: e.poster, badge: label || null,
        dots: e.isSeries && others[e.metaId] ? others[e.metaId].map(function (p) { return p.color; }) : null,
        progress: e.finished ? 0 : (e.duration ? e.time / e.duration : 0)
      }, function () {
        Screens.push('detail', { type: e.type, id: e.metaId, preview: { name: e.name, poster: e.poster, background: e.background, logo: e.logo } });
      });
      card._onFocus = function () {
        Hero.show({
          id: e.metaId, type: e.type, name: e.name, poster: e.poster, background: e.background, logo: e.logo,
          kicker: 'Continua a guardare' + (label ? ' · ' + label : ''),
          extraChip: chip,
          description: e.description || ''
        });
      };
      card._id = e.metaId;
      if (was === e.metaId) again = card;
      row._inner.appendChild(card);
    });
    inner.insertBefore(row, inner.firstChild);
    this.contRow = row;
    if (hadFocus) Nav.focus(again || row._inner.firstChild);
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
