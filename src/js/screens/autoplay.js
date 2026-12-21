/* Salotto — "Guarda ora" senza passare dall'elenco: sceglie, prova e se serve cambia sorgente. */
'use strict';

/* Lavora sopra la schermata delle sorgenti, che intanto si riempie come sempre:
 *   open()      copre l'elenco con "Scelgo la sorgente migliore"
 *   onStreams() a ogni addon che risponde: appena c'è una buona candidata la prova
 *   attempt()   prova insieme le migliori e apre nel player la prima che manda dati
 *   next()      quella sorgente non va: si passa alla successiva, dallo stesso punto
 *   manual()    toglie la copertura e lascia l'elenco, con il fuoco sulla migliore
 * La scelta la fa AutoPick (core/autopick.js); qui ci sono solo i passaggi. */
var AutoPlay = {
  s: null,             // schermata delle sorgenti, mentre si sta scegliendo
  item: null, race: null, timer: null, openedAt: 0, tries: 0, maxMbps: 0,
  failed: {},          // chiave della sorgente → quando non è partita
  MAX_TRIES: 4, RACERS: 3, GRACE: 500, PATIENCE: 5000, WARM_MS: 20000, MORE_MS: 7000, BETTER_MS: 2500, MIN_BYTES: 1024 * 1024, FAILED_TTL: 30 * 60 * 1000,

  isOpen: function () { return !!this.s; },

  /* nuovo titolo o episodio: si riparte da zero (le sorgenti fallite da poco restano escluse) */
  reset: function () { this.close(); this.tries = 0; this.maxMbps = 0; this.item = null; },

  open: function (screen, msg) {
    var self = this;
    this.close();
    this.s = screen;
    this.item = null;
    this.openedAt = Date.now();
    var p = screen.p, art = artFor(p.meta);
    setTitle($('sa-title'), p.meta.name, art.logo, 'sa-name');
    $('sa-sub').textContent = $('s-sub').textContent;
    $('sa-card').classList.remove('show');
    this.say(msg || 'Scelgo la sorgente migliore…');
    this.note('');
    $('s-auto').classList.add('show');
    screen.el.classList.add('auto');
    $('sa-manual')._onEnter = function () {
      if (Date.now() - self.openedAt < 700) return;   // è ancora l'OK di "Guarda ora"
      self.manual();
    };
    Nav.setScope($('s-auto'));
    Nav.focus($('sa-manual'));
  },
  close: function () {
    clearTimeout(this.timer); this.timer = null;
    this.endRace();
    if (!this.s) return;
    var el = this.s.el;
    this.s = null;
    $('s-auto').classList.remove('show');
    el.classList.remove('auto');
    Nav.blur();
    if (Screens.top() && Screens.top().el === el) Nav.setScope(el);
  },
  manual: function (msg) {
    var s = this.s, it = this.item;
    if (!s) return;
    this.close();
    s.focusBest(it);
    if (msg) toast(msg, 5000);
  },
  say: function (t) { $('sa-state').textContent = t; },
  note: function (t) { $('sa-note').textContent = t || ''; },

  /* ---------- scelta ---------- */
  context: function (screen) {
    var c = AutoPick.context(screen.p, screen.last);
    c.maxMbps = this.maxMbps;
    return c;
  },
  hasFailed: function (f) { var t = this.failed[f.key]; return !!t && Date.now() - t < this.FAILED_TTL; },
  markFailed: function (key) { if (key) this.failed[key] = Date.now(); },
  /* la migliore tra quelle che passano i filtri scelti dall'utente */
  pick: function (screen, ctx) { return this.picks(screen, ctx, 1)[0] || null; },
  picks: function (screen, ctx, n) {
    var self = this, list = screen.items.filter(function (it) {
      return !it.classList.contains('disabled') && StreamFilter.matches(it._f, screen.sel);
    });
    return AutoPick.top(list, ctx || this.context(screen), function (f) { return self.hasFailed(f); }, n);
  },

  /* un addon ha risposto (o hanno finito tutti): se c'è già una buona sorgente si aspetta un attimo
   * gli altri, se è mediocre un po' di più */
  onStreams: function () {
    var self = this, s = this.s;
    if (!s || this.item) return;
    clearTimeout(this.timer);
    if (s.done) { this.go(); return; }
    var ctx = this.context(s), it = this.pick(s, ctx);
    if (!it) return;
    var left = this.PATIENCE - (Date.now() - this.openedAt);
    if (AutoPick.score(it._f, ctx) >= AutoPick.GOOD) left = Math.min(left, this.GRACE);
    this.timer = setTimeout(function () { self.go(); }, Math.max(0, left));
  },
  /* prima di decidere serve sapere se il PC è acceso, ma solo se ci sono torrent */
  go: function () {
    var self = this, s = this.s;
    clearTimeout(this.timer); this.timer = null;
    if (!s) return;
    var token = s.token, torrents = s.items.some(function (it) { return it._f.kind === 'torrent' && !it.classList.contains('disabled'); });
    (torrents ? StreamServer.probe(15000) : Promise.resolve()).then(function () {
      if (self.s !== s || s.token !== token || self.item) return;
      var its = self.tries < self.MAX_TRIES ? self.picks(s, null, self.RACERS) : [];
      if (its.length) { self.attempt(its); return; }
      if (!s.done && self.tries < self.MAX_TRIES) return;   // arriveranno altre risposte
      self.giveUp();
    });
  },
  giveUp: function () {
    var s = this.s, ctx = this.context(s), self = this;
    if (ctx.pcOff) {
      ctx.pcOff = false;
      if (this.tries < this.MAX_TRIES && this.pick(s, ctx)) {   // resta solo roba che passa dal PC, ed è spento
        this.manual();
        PcAlert.open({ onOnline: function () { if (Screens.top() === s) { self.open(s); self.go(); } } });
        return;
      }
    }
    this.manual(!s.playable ? '' : this.tries ? 'Le sorgenti provate non partono: scegline una dall\'elenco'
      : 'Nessuna sorgente adatta da far partire da sola: scegli dall\'elenco');
  },

  /* ---------- tentativo ----------
   * Le migliori partono insieme e vince la prima che manda davvero dati; se è pronta una meno buona
   * si aspetta un attimo quella sopra. Un link diretto è pronto subito. Le altre si fermano. */
  attempt: function (its) {
    var self = this, s = this.s, token = s.token, race = { open: its.length, runs: [], ready: [], timer: null }, t0 = Date.now();
    this.item = its[0];
    this.race = race;
    this.tries++;
    this.paint(its[0]);
    this.say(its.length > 1 ? 'Provo le ' + its.length + ' migliori insieme…' : its[0]._f.kind === 'torrent' ? 'Collego il torrent…' : 'Avvio…');
    function alive() { return self.race === race && self.s === s && s.token === token; }
    function ready(it) {
      if (!alive()) return;
      Log.info('pronta in', Date.now() - t0, 'ms:', it._f.res || '?', it._f.kind);
      race.ready.push(it);
      race.ready.sort(function (a, b) { return its.indexOf(a) - its.indexOf(b); });
      if (race.ready[0] === its[0]) { self.launch(its[0]); return; }
      if (!race.timer) race.timer = setTimeout(function () { if (alive()) self.launch(race.ready[0]); }, self.BETTER_MS);
      settle();
    }
    /* nessuna delle altre può più arrivare: inutile aspettare */
    function settle() { if (race.ready.length && race.ready.length === race.open) self.launch(race.ready[0]); }
    function run(it) {
      var f = it._f;
      Log.info('scelta automatica:', f.name.replace(/\n/g, ' '), f.res || '?', f.kind, 'punti', Math.round(AutoPick.score(f, self.context(s))));
      if (f.kind !== 'torrent') { setTimeout(function () { ready(it); }, 400); return; }
      var w = StreamServer.warm(it._stream, function (st) {
        if (alive() && (st.speed || it === its[0])) self.note(st.peers + ' peer' + (st.speed ? '  ·  ' + fmtSpeed(st.speed) : ''));
      }, self.WARM_MS, s.p.video, self.MIN_BYTES);
      race.runs.push({ it: it, w: w });
      w.then(function () { ready(it); }, function (e) {
        if (!alive()) return;
        Log.error('scelta automatica', e.message);
        if (!StreamServer.isOffline()) self.markFailed(f.key);
        race.open--;
        if (race.open) settle(); else self.retry();
      });
    }
    its.slice().forEach(run);
    /* ancora niente: entrano in gara anche le successive, senza aspettare che le prime si arrendano */
    race.more = setTimeout(function () {
      if (!alive() || race.ready.length) return;
      var hash = function (f) { return f.kind === 'torrent' ? f.key.split(':')[0] : f.key; };
      var tried = its.map(function (x) { return hash(x._f); });
      var next = AutoPick.top(s.items.filter(function (x) {
        return !x.classList.contains('disabled') && StreamFilter.matches(x._f, s.sel);
      }), self.context(s), function (f) { return self.hasFailed(f) || tried.indexOf(hash(f)) >= 0; }, 2);
      if (!next.length) return;
      self.say('Sono lente, ne provo altre…');
      race.open += next.length;
      next.forEach(function (x) { its.push(x); });
      next.forEach(run);
    }, this.MORE_MS);
  },
  /* chiude la gara: annulla le connessioni di prova e ferma sul server i torrent che non hanno vinto */
  endRace: function (winner) {
    var race = this.race;
    if (!race) return;
    this.race = null;
    clearTimeout(race.timer); clearTimeout(race.more);
    race.runs.forEach(function (r) {
      r.w.cancel();
      if (r.it !== winner) StreamServer.drop(r.it._stream);
    });
  },
  /* nessuna è partita: si passa alle successive */
  retry: function () {
    this.endRace();
    this.item = null;
    $('sa-card').classList.remove('show');
    this.say('Non partono, provo le prossime…');
    this.note('');
    this.go();
  },
  launch: function (it) {
    var s = this.s;
    if (!s || Screens.top() !== s) return;
    this.endRace(it);
    this.close();
    Nav.focus(it);   // tornando dal player il fuoco è sulla sorgente in uso
    it._play(true);
  },
  paint: function (it) {
    var tags = $('sa-tags'), f = it._f;
    tags.innerHTML = '';
    streamTags(AutoPick.text(it._stream)).forEach(function (t) { tags.appendChild(pill(t[0], 'tag ' + t[1])); });
    $('sa-from').textContent = it._addonName;
    $('sa-why').textContent = AutoPick.why(f, this.context(this.s)).join('  ·  ');
    $('sa-card').classList.add('show');
    this.note('');
  },

  /* ---------- dal player ----------
   * il player riceve questi agganci solo se la sorgente l'ha scelta Salotto:
   * next(sec) cambia sorgente e riprende da lì (false = non ce ne sono altre); lighter(sec) idem ma più leggera */
  hooks: function (screen, it) {
    var self = this, token = screen.token;
    function lightCtx() {
      var c = self.context(screen), v = AutoPick.mbps(it._f, c);
      if (v) c.maxMbps = v * 0.7;
      return c;
    }
    function lightPick() {
      var c = lightCtx();
      return c.maxMbps && self.tries < self.MAX_TRIES ? self.pick(screen, c) : null;
    }
    function swap(sec, msg) {
      setTimeout(function () {   // fuori dal callback di AVPlay
        if (screen.token !== token || !Screens.top() || Screens.top().name !== 'player') return;
        Screens.back();
        if (it._f.kind === 'torrent') StreamServer.drop(it._stream);
        screen.p.startAt = sec;
        self.open(screen, msg);
        // il PC può essersi spento durante la visione: lo si chiede di nuovo prima di dare la colpa al torrent
        (it._f.kind === 'torrent' ? StreamServer.probe() : Promise.resolve()).then(function (st) {
          if (st === 'offline') delete self.failed[it._f.key];
          if (self.s === screen) self.go();
        });
      }, 0);
    }
    return {
      next: function (sec) {
        var had = self.failed[it._f.key];
        self.markFailed(it._f.key);
        if (self.tries >= self.MAX_TRIES || !self.pick(screen)) {
          if (had) self.failed[it._f.key] = had; else delete self.failed[it._f.key];
          return false;
        }
        swap(sec, 'Quella non va, provo un\'altra sorgente…');
        return true;
      },
      hasLighter: function () { return !!lightPick(); },
      lighter: function (sec) {
        if (!lightPick()) return false;
        self.maxMbps = lightCtx().maxMbps;
        swap(sec, 'Passo a una sorgente più leggera…');
        return true;
      }
    };
  }
};
