/* Salotto — schermata "Stasera cosa guardo?": due domande, poi tre proposte a tutto schermo. */
'use strict';

/* Passi: time → genre → results. Indietro torna al passo prima; dal primo si esce.
 * La logica (cosa proporre) è in core/tonight.js. */
Screens.register('tonight', {
  step: null, time: null, genre: null, items: [], bg: 'a',

  show: function () {
    var self = this;
    this.items = []; this.lastBg = null;
    this.token = null;
    $('tn-a').classList.remove('show'); $('tn-b').classList.remove('show');
    clearInterval(this.clock);
    this.clock = setInterval(function () { self.paintEnds(); }, 20000);
    this.askTime();
  },
  leave: function () { this.token = null; clearInterval(this.clock); clearTimeout(this.heroT); },
  resume: function () {
    this.paintEnds();
    if (this.step === 'message' && this.retry) this.retry();   // di ritorno dalle Impostazioni
  },

  /* mostra un solo riquadro e ne riavvia l'animazione d'ingresso */
  pane: function (step) {
    this.step = step;
    this.el.setAttribute('data-step', step);
    ['time', 'genre', 'wait', 'message', 'results'].forEach(function (s) {
      var p = $('tn-' + s);
      p.classList.remove('on');
      if (s === step) { void p.offsetWidth; p.classList.add('on'); }
    });
    Nav.blur();
    Nav.setScope($('tn-' + step));
  },
  glow: function (color) {
    $('tn-glow').style.background = 'radial-gradient(ellipse at 50% 110%, ' + color + ' 0%, transparent 62%)';
  },
  endsAt: function (min) { return clockText(new Date(Date.now() + min * 60000)); },

  /* ---------- 1. quanto tempo ---------- */
  askTime: function () {
    var self = this, box = $('tn-times'), want = Tonight.last().time, focus = null;
    this.token = null;
    this.clearBg();
    this.glow('#e50914');
    box.innerHTML = '';
    this.ends = [];
    Tonight.TIMES.forEach(function (t, i) {
      var c = h('div', 'tn-time focusable');
      c.appendChild(h('div', 'tn-time-label', t.label));
      c.appendChild(h('div', 'tn-time-big', t.big));
      var e = h('div', 'tn-time-end');
      c.appendChild(e);
      self.ends.push({ el: e, time: t });
      c.style.animationDelay = (i * 0.07) + 's';
      c._onEnter = function () { self.time = t; self.askGenre(); };
      box.appendChild(c);
      if (t.key === want) focus = c;
    });
    this.paintEnds();
    this.pane('time');
    Nav.focus(focus || box.children[2]);
  },
  /* gli orari di fine seguono l'orologio */
  paintEnds: function () {
    var self = this;
    (this.ends || []).forEach(function (o) {
      o.el.textContent = o.time.end ? 'Finisci entro le ' + self.endsAt(o.time.end) : 'Oltre due ore';
    });
    if (this.step === 'results' && this.cur) this.chips(this.cur);
  },

  /* ---------- 2. che genere ---------- */
  askGenre: function () {
    var self = this, box = $('tn-genres'), want = Tonight.last().genre, focus = null;
    this.token = null;
    this.clearBg();
    box.innerHTML = '';
    $('tn-genre-k').textContent = this.time.label + ' · ' + this.time.big;
    var list = Tonight.genresFor(this.time);
    box.classList.toggle('wide', list.length <= 8);   // quattro per riga invece di cinque
    list.forEach(function (g, i) {
      var c = h('div', 'tn-genre focusable' + (g.key === 'any' ? ' any' : ''));
      var tint = h('div', 'tn-genre-tint');
      tint.style.background = 'linear-gradient(135deg, ' + g.color + ', rgba(7,8,12,0.2))';
      c.appendChild(tint);
      c.appendChild(h('div', 'tn-genre-name', g.label));
      c.style.animationDelay = (i * 0.035) + 's';
      c._onFocus = function () { self.glow(g.color); };
      c._onEnter = function () { self.genre = g; self.find(); };
      box.appendChild(c);
      if (g.key === want) focus = c;
    });
    this.pane('genre');
    Nav.focus(focus || box.firstChild);
  },

  /* ---------- ricerca ---------- */
  find: function () {
    var self = this, token = this.token = {}, started = Date.now(), avoid = this.items;
    Tonight.remember(this.time, this.genre);
    if (!Services.key()) {
      this.message('Manca la chiave TMDB', 'Le proposte arrivano da TMDB. Aggiungi la tua chiave gratuita in Impostazioni → Abbonamenti: ' +
        'da lì scegli anche i servizi che paghi.', 'Apri Impostazioni', function () { self.openSettings(); },
      function () { if (Services.key()) self.find(); });
      return;
    }
    this.clearBg();
    this.pane('wait');
    Tonight.pick(this.time, this.genre, Tonight.COUNT, avoid).then(function (items) {
      // un attimo di attesa anche se la rete è veloce, così il passaggio non lampeggia
      setTimeout(function () {
        if (self.token !== token) return;
        if (items.length) { self.items = items; self.results(); return; }
        self.message('Non ho trovato niente', 'Con questo tempo e questo genere non resta nulla da proporti.', 'Cambia genere', function () { self.askGenre(); });
      }, Math.max(0, 900 - (Date.now() - started)));
    }, function (e) {
      if (self.token !== token) return;
      Log.error('stasera', e.message);
      var badKey = /HTTP 401/.test(e.message);
      if (badKey) self.message('La chiave TMDB non funziona', 'Controllala in Impostazioni → Abbonamenti.', 'Apri Impostazioni', function () { self.openSettings(); }, function () { self.find(); });
      else self.message('TMDB non risponde', 'Controlla la connessione del TV e riprova.', 'Riprova', function () { self.find(); });
    });
  },
  openSettings: function () {
    Screens.map.settings.cat = 'services';
    Screens.push('settings');
  },
  message: function (title, text, label, onEnter, retry) {
    this.retry = retry || null;
    $('tn-msg-title').textContent = title;
    $('tn-msg-text').textContent = text;
    var a = $('tn-msg-actions');
    a.innerHTML = '';
    a.appendChild(makeButton(label, onEnter, 'primary'));
    this.pane('message');
    Nav.first();
  },

  /* ---------- 3. le proposte ---------- */
  results: function () {
    var self = this, box = $('tn-picks');
    this.replacing = null;
    box.innerHTML = '';
    this.items.forEach(function (it, i) { box.appendChild(self.card(it, i)); });
    var more = h('div', 'tn-more focusable');
    more.appendChild(h('div', 'tn-more-ico', '+3'));
    more.appendChild(h('div', 'tn-more-label', 'Altre proposte'));
    more.style.animationDelay = '.5s';
    more._onEnter = function () { self.find(); };
    box.appendChild(more);
    var missing = !Services.mine().length;
    $('tn-hint-svc').style.display = missing ? '' : 'none';
    this.pane('results');
    Nav.focus(box.firstChild);
  },
  card: function (it, i) {
    var self = this, c = h('div', 'tn-pick focusable'), img = h('div', 'tn-pick-img');
    if (it.thumb) img.appendChild(Lazy.img(it.thumb));
    img.appendChild(h('div', 'tn-pick-shade'));
    img.appendChild(h('div', 'tn-pick-name', it.name));
    c.appendChild(img);
    c._item = it;
    c.style.animationDelay = (0.1 + i * 0.13) + 's';
    c._onFocus = function () { self.hero(it); };
    c._onEnter = function () {
      Screens.push('detail', { type: it.type, id: it.id, preview: {
        id: it.id, type: it.type, name: it.name, description: it.description, poster: it.poster,
        background: it.background, logo: it.logo, year: it.year, genres: it.genres
      } });
    };
    return c;
  },
  hero: function (it) {
    var self = this, info = $('tn-info'), first = !this.cur;
    if (this.cur === it) return;
    this.cur = it;
    clearTimeout(this.heroT);
    info.classList.add('swap');
    this.heroT = setTimeout(function () {
      if (self.cur !== it) return;
      $('tn-k').textContent = it.services.length ? 'Incluso con ' + it.services.map(function (s) { return s.label; }).join(' e ') :
        Services.mine().length ? 'Non è nei tuoi abbonamenti' : 'La mia proposta';
      $('tn-k').classList.toggle('off', !it.services.length && Services.mine().length > 0);
      setTitle($('tn-title'), it.name, it.logo, 'h-name');
      self.chips(it);
      $('tn-desc').textContent = it.description;
      info.classList.remove('swap');
      self.setBg(it);
    }, first ? 0 : 170);
  },
  chips: function (it) {
    var box = $('tn-chips'), m = it.minutes;
    box.innerHTML = '';
    if (m) box.appendChild(pill((it.type === 'series' ? 'Un episodio finisce alle ' : 'Finisce alle ') + this.endsAt(m), 'accent'));
    if (it.year) box.appendChild(pill(it.year, 'plain'));
    if (m) box.appendChild(pill(m + ' min', 'plain'));
    if (it.seasons) box.appendChild(pill(it.seasons + (it.seasons === 1 ? ' stagione' : ' stagioni'), 'plain'));
    if (it.vote) box.appendChild(pill('TMDB ' + it.vote, 'ghost'));
    it.genres.slice(0, it.type === 'series' ? 1 : 2).forEach(function (g) { box.appendChild(pill(g, 'ghost')); });
  },
  clearBg: function () {
    clearTimeout(this.heroT);
    this.cur = null; this.lastBg = null;
    $('tn-a').classList.remove('show'); $('tn-b').classList.remove('show');
  },
  /* dissolvenza tra due livelli; se TMDB non dà l'immagine si prova quella di MetaHub */
  setBg: function (it) {
    var self = this;
    function put(url) {
      if (self.cur !== it) return;
      var next = self.bg === 'a' ? 'b' : 'a', el = $('tn-' + next);
      el.style.backgroundImage = 'url("' + url + '")';
      el.classList.add('show');
      $('tn-' + self.bg).classList.remove('show');
      self.bg = next;
    }
    Lazy.load(it.background, put, function () { Lazy.load(artFor({ id: it.id }).bg, put); });
  },

  /* tasto rosso: "già visto", al suo posto arriva un'altra proposta */
  seen: function () {
    var self = this, old = Nav.current, it = old && old._item, token = this.token;
    if (!it || this.replacing) return;   // una alla volta, per non pescare due volte lo stesso titolo
    this.replacing = old;
    Tonight.dismiss(it);
    old.classList.add('gone');
    toast('Ok, non te lo propongo più');
    Tonight.pick(this.time, this.genre, 1, this.items).then(function (r) {
      if (self.token !== token) return;
      self.replacing = null;
      var i = self.items.indexOf(it), had = (Screens.top() === self ? Nav.current : self.lastFocus) === old;
      if (r.length) {
        self.items[i] = r[0];
        var c = self.card(r[0], 0);
        old.parentNode.replaceChild(c, old);
        if (had) self.refocus(c);
        return;
      }
      self.items.splice(i, 1);
      var next = old.nextSibling;
      old.parentNode.removeChild(old);
      if (had) self.refocus(next);
    }, function (e) {
      Log.error('stasera', e.message);
      if (self.token !== token) return;
      self.replacing = null;
      old.classList.remove('gone');
      toast('Non riesco a trovarne un altro: ' + e.message, 4000);
    });
  },
  /* il fuoco sulla nuova card, anche se nel frattempo si è aperta un'altra schermata sopra */
  refocus: function (el) {
    if (Screens.top() === this) Nav.focus(el); else this.lastFocus = el;
  },

  onKey: function (e) {
    var k = e.keyCode;
    if (k === KEY.RED && this.step === 'results') { this.seen(); return true; }
    if (k !== KEY.BACK && k !== KEY.ESC && k !== KEY.BACKSPACE) return false;
    if (this.step === 'time') return false;
    if (this.step === 'genre') this.askTime(); else this.askGenre();
    return true;
  }
});
$('tab-tonight')._onEnter = function () { Screens.push('tonight'); };
