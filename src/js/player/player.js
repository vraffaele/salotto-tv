/* Salotto — player AVPlay (decoder hardware Samsung). */
'use strict';

/* ---------- Player ---------- */
var Player = {
  av: null, p: null, state: 'idle', time: 0, duration: 0,
  pendingSeek: null, seekStreak: 0, lastSeekAt: 0,
  menuOpen: false, styleOpen: false, subText: '', errorShown: false,
  audioTracks: [], subs: null,

  start: function (p) {
    // p: { url, title, subtitle, meta, video, type, videoId, startAt, nextVideo, stream, auto }
    // auto (solo se la sorgente l'ha scelta Salotto): { next(sec), hasLighter(), lighter(sec) }, vedi autoplay.js
    var self = this;
    this.p = p; this.time = (p.startAt || 0) * 1000; this.duration = 0; this.state = 'loading';
    this.pendingSeek = null; this.errorShown = false; this.audioTracks = [];
    this.subs = { mode: 'none', cues: [], offset: 0, external: [], embedded: [], activeKey: 'none' };
    this.wantExternalLang = null;  // la richiesta del video precedente non vale per questo
    this.lastSub = '';
    this.next = { stream: null, prefetched: false, shown: false, dismissed: false };
    this.hideNext();
    this.ready = false; this.intros = []; this.introSkipped = null; this.okFrom = 0;
    this.showIntro(null);
    this.hidePauseInfo();
    this.stalls = []; this.stallTimer = null; this.startedAt = 0;
    $('p-stall').classList.remove('show');
    var art = artFor(p.meta || {});
    setTitle($('p-title'), p.title || '', art.logo, 'p-name');
    $('p-sub').textContent = p.subtitle || '';
    $('p-error').classList.remove('show');
    $('screen-player').classList.toggle('live', !!p.live);
    this.setSubText('');
    this.spinner(true);
    this.showOsd(true);
    this.av = (window.webapis && webapis.avplay) ? webapis.avplay : Html5AV;
    var av = this.av;
    Log.info('play', p.url);
    try { av.stop(); } catch (e) {}
    try { av.close(); } catch (e) {}
    try {
      av.open(p.url);
      if (p.ua) { try { av.setStreamingProperty('USER_AGENT', p.ua); } catch (e) {} }
      var scale = 1920 / (window.innerWidth || 1920);
      av.setDisplayRect(0, 0, Math.round(1920 * scale), Math.round(1080 * scale));
      try { av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e) {}
      av.setListener({
        onbufferingstart: function () { self.spinner(true); self.stalled(); },
        onbufferingprogress: function (pct) { $('p-buf').textContent = pct ? pct + '%' : ''; },
        onbufferingcomplete: function () { self.spinner(false); clearTimeout(self.stallTimer); },
        oncurrentplaytime: function (ms) { if (ms > 0) self.time = ms; self.renderProgress(); self.checkNext(); self.checkIntro(); },
        onstreamcompleted: function () { self.onEnded(); },
        onerror: function (err) { Log.error('avplay', err); self.fail('Errore di riproduzione (' + err + ').'); },
        onevent: function (type, data) { Log.info('avplay evento', type, data); },
        onsubtitlechange: function (duration, text) { if (self.subs.mode === 'embedded' && self.subs.ready) self.embeddedSub(text, duration); },
        ondrmevent: function () {}
      });
      av.prepareAsync(function () {
        if (self.p !== p) return;
        clearTimeout(self.startTimer);
        self.startedAt = Date.now();
        self.duration = av.getDuration() || 0;
        Intro.find(p, self.duration).then(function (list) { if (self.p === p) self.intros = list; });
        av.play();
        self.state = 'playing';
        // AVPlay accetta setSelectTrack e seekTo solo a riproduzione avviata, e non due operazioni
        // insieme (altrimenti PLAYER_ERROR_INVALID_STATE): prima il punto di ripresa, poi le tracce.
        if (p.startAt > 5) {
          var tries = 0;
          var seek = function () {
            if (self.p !== p) return;
            av.seekTo(Math.floor(p.startAt * 1000), function () {
              self.spinner(false); self.loadTracks();
            }, function (e) {
              Log.error('seek iniziale', e);
              if (++tries < 4) setTimeout(seek, 1500);   // il flusso del torrent può non essere ancora pronto
              else { self.spinner(false); self.loadTracks(); }
            });
          };
          seek();
        } else { self.spinner(false); self.loadTracks(); }
        self.showOsd();
      }, function (err) {
        Log.error('prepare', err);
        self.fail('Impossibile aprire il video (' + err + '). Prova un\'altra sorgente.');
      });
    } catch (e) {
      Log.error('player', e.message);
      this.fail('Errore: ' + e.message);
    }
    // scelta automatica: se dopo 20 s non c'è ancora il video si prova un'altra sorgente
    clearTimeout(this.startTimer);
    if (p.auto && this.state === 'loading') this.startTimer = setTimeout(function () {
      if (self.p === p && self.state === 'loading') { Log.info('avvio troppo lento'); self.tryNext(); }
    }, 20000);
    if (!p.live) this.loadExternalSubs();
    clearInterval(this.saveTimer); clearInterval(this.subTimer);
    this.saveTimer = setInterval(function () { self.saveProgress(); }, 10000);
    this.subTimer = setInterval(function () { self.updateExternalSub(); }, 200);
  },

  stop: function () {
    this.saveProgress();
    if (this.p && this.duration) Refract.report(this.p, this.time / 1000, this.duration / 1000, 'stopped');
    clearInterval(this.saveTimer); clearInterval(this.subTimer);
    clearTimeout(this.seekTimer); clearTimeout(this.osdTimer); clearTimeout(this.embTimer); clearTimeout(this.trackTimer);
    this.pendingSeek = null;
    clearTimeout(this.pauseTimer);
    clearTimeout(this.startTimer); clearTimeout(this.stallTimer);
    $('p-stall').classList.remove('show');
    this.hidePauseInfo();
    this.hideNext();
    this.showIntro(null);
    WaitCard.close(true);
    if (this.av) {
      try { this.av.stop(); } catch (e) {}
      try { this.av.close(); } catch (e) {}
    }
    this.state = 'idle';
    this.p = null;
    this.setSubText('');
    this.closeMenu();
    $('p-error').classList.remove('show');
    this.errorShown = false;
    this.spinner(false);
  },

  /* ---- stato e OSD ---- */
  spinner: function (on) { $('p-spinner').classList.toggle('show', !!on); if (!on) $('p-buf').textContent = ''; },
  /* passa alla prossima sorgente dal punto in cui si era; false se non si può */
  tryNext: function () {
    var p = this.p;
    if (!p || !p.auto) return false;
    if (p.switching) return true;   // AVPlay può segnalare più errori di fila
    p.switching = p.auto.next(this.resumeAt());
    return p.switching;
  },
  /* punto da cui riprendere con un'altra sorgente; nei primi secondi il salto iniziale può non essere avvenuto */
  resumeAt: function () {
    var t = Math.floor(this.time / 1000);
    return Date.now() - this.startedAt < 20000 ? Math.max(t, this.p.startAt || 0) : t;
  },
  /* il video si è fermato a caricare: se capita spesso (o a lungo) si propone una sorgente più leggera */
  stalled: function () {
    var self = this, p = this.p, now = Date.now();
    if (!p || !p.auto || this.state !== 'playing' || this.pendingSeek !== null) return;
    if (now - this.startedAt < 10000 || now - this.lastSeekAt < 10000) return;   // normale all'avvio e dopo un salto
    function offer() {
      if (self.p !== p || !p.auto.hasLighter()) return;
      $('p-stall').classList.add('show');
      clearTimeout(self.stallHide);
      self.stallHide = setTimeout(function () { $('p-stall').classList.remove('show'); }, 15000);
    }
    this.stalls = this.stalls.filter(function (t) { return now - t < 5 * 60 * 1000; });
    this.stalls.push(now);
    clearTimeout(this.stallTimer);
    if (this.stalls.length >= 3) offer();
    else this.stallTimer = setTimeout(offer, 15000);
  },
  fail: function (msg) {
    var live = this.p && this.p.live;
    if (live && Live.onFail()) return;
    if (this.tryNext()) return;
    this.spinner(false);
    this.errorShown = true;
    this.state = 'error';
    this.checkIntro();
    var e = $('p-error');
    e.textContent = live
      ? 'Questo canale ora non si vede.\n\nPremi ▲ ▼ per cambiare canale, OK per l\'elenco, Indietro per la guida.'
      : msg + '\n\nPremi OK o Indietro per tornare alle sorgenti.';
    e.classList.add('show');
  },
  showOsd: function (persistent) {
    var osd = $('p-osd'), self = this;
    osd.classList.add('show');
    $('screen-player').classList.add('osd-on');
    this.renderProgress();
    clearTimeout(this.osdTimer);
    if (!persistent && this.state === 'playing') {
      this.osdTimer = setTimeout(function () {
        if (self.menuOpen) return;
        osd.classList.remove('show');
        $('screen-player').classList.remove('osd-on');
      }, 4000);
    }
  },
  osdVisible: function () { return $('p-osd').classList.contains('show'); },
  renderProgress: function () {
    var d = this.duration, t = this.pendingSeek !== null ? this.pendingSeek : this.time;
    $('p-fill').style.width = d ? Math.min(100, this.time / d * 100) + '%' : '0%';
    var mark = $('p-seek');
    if (this.pendingSeek !== null && d) {
      mark.style.display = 'block';
      mark.style.left = Math.min(100, t / d * 100) + '%';
      $('p-seek-t').textContent = fmtTime(t / 1000);
    } else mark.style.display = 'none';
    $('p-time').textContent = fmtTime(t / 1000);
    $('p-remain').textContent = d ? '−' + fmtTime(Math.max(0, d - t) / 1000) : '';
    $('p-ends').textContent = d ? 'Finisce alle ' + clockText(new Date(Date.now() + Math.max(0, d - t))) : '';
    $('p-clock').textContent = clockText();
    var st = $('p-state');
    if (this.state === 'paused') { st.textContent = 'In pausa'; st.className = 'p-state paused'; }
    else if (this.pendingSeek !== null) { st.textContent = (t >= this.time ? '▶▶  +' : '◀◀  −') + fmtTime(Math.abs(t - this.time) / 1000); st.className = 'p-state seeking'; }
    else { st.textContent = ''; st.className = 'p-state'; }
  },

  /* ---- schermata di pausa "Stai guardando" ---- */
  showPauseInfo: function () {
    var p = this.p;
    if (!p || this.state !== 'paused' || this.menuOpen) return;
    var art = artFor(p.meta || {});
    setTitle($('pp-title'), p.meta.name, art.logo, 'pp-name');
    $('pp-sub').textContent = p.video ? epTitle(p.video) : (p.meta.releaseInfo || '');
    $('pp-desc').textContent = (p.video && (p.video.overview || p.video.description)) || p.meta.description || '';
    $('p-pause').classList.add('show');
    $('screen-player').classList.add('pause-on');
    $('p-osd').classList.remove('show');
    $('screen-player').classList.remove('osd-on');
  },
  hidePauseInfo: function () { $('p-pause').classList.remove('show'); $('screen-player').classList.remove('pause-on'); },
  pauseInfoVisible: function () { return $('p-pause').classList.contains('show'); },

  /* ---- salta sigla ---- */
  showIntro: function (seg) {
    this.intro = seg;   // la sigla che OK salterebbe adesso
    $('p-intro').classList.toggle('show', !!seg);
    $('screen-player').classList.toggle('intro-on', !!seg);
    $('p-intro-t').textContent = 'Salta sigla';
    $('p-ok').textContent = seg ? 'salta sigla' : 'pausa';
  },
  /* Il pulsante c'è solo quando OK salta davvero: non in pausa, durante un salto, nei menu o col prossimo episodio.
   * ready: prima che il salto al punto di ripresa sia finito AVPlay non ne accetta un altro. */
  checkIntro: function () {
    var ok = this.ready && this.state === 'playing' && this.pendingSeek === null && !this.menuOpen && !$('p-next').classList.contains('show');
    var seg = ok ? Intro.current(this.intros, this.time) : null;
    // il TV può atterrare poco prima del punto chiesto: il pulsante non deve ricomparire
    if (seg && seg === this.introSkipped && this.time > seg.end - 15000) seg = null;
    if (seg && this.duration && seg.end >= this.duration) seg = null;   // tempi di un'altra versione dell'episodio
    if (seg !== this.intro) this.showIntro(seg);
  },
  skipIntro: function () {
    clearTimeout(this.seekTimer);
    this.introSkipped = this.intro;
    this.pendingSeek = this.intro.end - 1000;   // meglio un secondo di sigla che perdere l'inizio della scena
    this.lastSeekAt = Date.now();
    // il TV può metterci qualche secondo: il pulsante lo dice, e altri OK intanto non mettono in pausa
    this.okFrom = Date.now() + 15000;
    this.showIntro(null);
    $('p-intro').classList.add('show');
    $('screen-player').classList.add('intro-on');
    $('p-intro-t').textContent = 'Salto…';
    this.seekNow(true);
  },

  /* ---- prossimo episodio ---- */
  hideNext: function () { $('p-next').classList.remove('show'); $('screen-player').classList.remove('next-on'); },
  checkNext: function () {
    var p = this.p, n = this.next, self = this;
    if (!p || !p.nextVideo || !this.duration || !Store.get('autoNext', true)) return;
    var remain = (this.duration - this.time) / 1000;
    if (!n.prefetched && remain < 120) {
      n.prefetched = true;
      var want = p.stream || {}, found = null, all = [];
      var ready = function (s, f) {
        // per i torrent il server sceglie il file dell'episodio e riceve i tracker prima di partire
        StreamServer.prepare(s, p.nextVideo).then(function () {
          if (self.p !== p) return;
          n.stream = AutoPick.ref(f);
          n.stream.url = StreamServer.playUrl(s);
          n.stream.manual = !!(found && want.manual);
          Log.info('prossimo episodio pronto', f.name);
        });
      };
      Addons.streams(p.type, p.nextVideo.id, function (addon, streams) {
        if (self.p !== p || found) return;
        streams.forEach(function (s) {
          if (found || !StreamServer.canPlay(s)) return;
          var d = AutoPick.describe(addon, s);
          all.push({ s: s, _f: d });
          var bg = s.behaviorHints && s.behaviorHints.bingeGroup;
          if ((want.binge && bg === want.binge) || (!want.binge && addon.manifest.id === want.addon && (s.name || '') === want.name)) {
            found = d;
            ready(s, d);
          }
        });
      }).then(function () {
        // la stessa sorgente non c'è per il prossimo episodio: ne sceglie una Salotto
        if (self.p !== p || found || !p.auto) return;
        var sel = StreamFilter.load(), ctx = AutoPick.context({ meta: p.meta, video: p.nextVideo }, null);
        var b = AutoPick.best(all.filter(function (x) { return StreamFilter.matches(x._f, sel); }), ctx,
          function (f) { return AutoPlay.hasFailed(f); });
        if (b) ready(b.s, b._f);
      });
    }
    if (n.stream && !n.dismissed && remain <= 25 && remain > 0) {
      if (!n.shown) {
        n.shown = true;
        var v = p.nextVideo, art = artFor(p.meta);
        var th = $('pn-thumb'); th.innerHTML = '';
        th.appendChild(Lazy.img(v.thumbnail || art.bg));
        $('pn-title').textContent = epTitle(v);
        $('p-next').classList.add('show');
        $('screen-player').classList.add('next-on');
      }
      $('pn-k').textContent = 'Prossimo episodio tra ' + Math.ceil(remain) + ' s';
      $('pn-fill').style.width = Math.max(0, Math.min(100, (25 - remain) / 25 * 100)) + '%';
    }
  },
  /* "Aspettami": l'episodio dopo non l'ha visto qualcuno con cui si guarda la serie. Lo chiede una volta sola,
   * anche a chi ha già scelto di non aspettare. true se ha chiesto: go() prosegue, se no si torna alla scheda */
  askWait: function (go) {
    var self = this, p = this.p, ids = p.nextVideo ? Together.missing(p.meta.id, p.nextVideo.id, true) : [];
    if (!ids.length) return false;
    var people = ids.map(People.get, People), names = People.names(people);
    this.hideNext();
    if (this.menuOpen) this.closeMenu();
    if (this.state === 'playing') { try { this.av.pause(); } catch (e) {} this.state = 'paused'; }
    WaitCard.open({
      people: people, title: 'Davvero non vuoi aspettare ' + names + '?',
      text: 'State guardando insieme "' + p.meta.name + '": ' + names + (people.length > 1 ? ' non hanno' : ' non ha') + ' ancora visto ' + epLabel(p.nextVideo) + '.',
      actions: [{ label: 'Aspetta', onPick: function () {
        self.time = self.duration;   // questo episodio è finito
        self.saveProgress();
        Screens.back();
        if (Screens.top().name === 'streams') Screens.back();
      } }, { label: 'Guarda lo stesso', onPick: function () { Together.agree(p.meta.id, ids, true); go(); } }]
    });
    return true;
  },
  playNext: function () {
    var p = this.p, n = this.next, self = this;
    if (!p || !n.stream) return false;
    this.time = this.duration;
    this.saveProgress();
    var v = p.nextVideo;
    var np = {
      url: n.stream.url, title: p.meta.name,
      subtitle: epTitle(v),
      meta: p.meta, video: v, type: p.type, videoId: v.id, startAt: 0,
      nextVideo: nextEpisode(p.meta, v), stream: n.stream
    };
    Store.set('lastStream.' + p.meta.id, { addon: n.stream.addon, name: n.stream.name, binge: n.stream.binge, manual: n.stream.manual });
    // la lista sorgenti, quando ci torni, mostrerà l'episodio nuovo
    var stale = Screens.map.streams.stale = { meta: p.meta, video: v, type: p.type, videoId: v.id, startAt: 0 };
    // se questa non parte, la schermata delle sorgenti sceglie da capo per l'episodio nuovo
    if (p.auto) np.auto = {
      next: function (sec) {
        AutoPlay.markFailed(n.stream.key);
        stale.auto = true; stale.startAt = sec;
        setTimeout(function () { if (self.p === np) Screens.back(); }, 0);
        return true;
      },
      hasLighter: function () { return false; }, lighter: function () { return false; }
    };
    this.stop();
    this.start(np);
    toast('▶  ' + epLabel(v));
    return true;
  },

  /* ---- comandi ---- */
  togglePause: function () {
    if (this.state === 'playing') {
      try { this.av.pause(); } catch (e) {}
      this.state = 'paused';
      this.saveProgress();
      Refract.report(this.p, this.time / 1000, this.duration / 1000, 'paused');
      this.checkIntro();
      this.showOsd(true);
      var self = this;
      clearTimeout(this.pauseTimer);
      this.pauseTimer = setTimeout(function () { self.showPauseInfo(); }, 5000);
    } else if (this.state === 'paused') {
      clearTimeout(this.pauseTimer);
      this.hidePauseInfo();
      try { this.av.play(); } catch (e) {}
      this.state = 'playing';
      this.checkIntro();
      this.showOsd();
    }
  },
  seekBy: function (sec, accelerate) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var now = Date.now();
    if (accelerate) {
      this.seekStreak = (now - this.lastSeekAt < 450) ? this.seekStreak + 1 : 0;
      if (this.seekStreak > 10) sec *= 6; else if (this.seekStreak > 4) sec *= 3;
    }
    this.lastSeekAt = now;
    var base = this.pendingSeek !== null ? this.pendingSeek : this.time;
    var max = this.duration ? this.duration - 3000 : base + sec * 1000;
    this.pendingSeek = Math.max(0, Math.min(max, base + sec * 1000));
    this.checkIntro();
    this.showOsd(this.state === 'paused');
    var self = this;
    clearTimeout(this.seekTimer);
    this.seekTimer = setTimeout(function () { self.seekNow(); }, 700);
  },
  /* va al punto scelto (pendingSeek); skip: è il salto della sigla */
  seekNow: function (skip) {
    function done(ok) {
      self.pendingSeek = null; self.spinner(false); self.renderProgress();
      if (!skip) return;
      self.okFrom = ok ? Date.now() + 1000 : 0;
      self.showIntro(null);
    }
    var self = this, target = this.pendingSeek;
    if (target === null) return;
    this.spinner(true);
    try {
      this.av.seekTo(Math.floor(target), function () {
        self.time = target; done(true);
        if (skip) { try { Log.info('sigla saltata: chiesto', target, 'arrivato', self.av.getCurrentTime()); } catch (e) {} }
      }, function (e) { Log.error('seek', e); done(false); });
    } catch (e) { Log.error('seek', e.message); done(false); }
  },

  onKey: function (e) {
    var k = e.keyCode, self = this;
    if (WaitCard.isOpen()) return WaitCard.onKey(e);
    if (this.p && this.p.live && !this.menuOpen) return Live.onKey(e);
    if (k === KEY.RED && $('p-stall').classList.contains('show') && this.p.auto) {
      if (!this.p.switching) this.p.switching = this.p.auto.lighter(this.resumeAt());
      return true;
    }
    if (this.errorShown) {
      if (k === KEY.ENTER) { Screens.back(); return true; }
      return false;
    }
    if (this.pauseInfoVisible()) {
      this.hidePauseInfo();
      if (k === KEY.ENTER || k === KEY.PLAY || k === KEY.PLAYPAUSE) { this.togglePause(); return true; }
      this.showOsd(true);
      return true;
    }
    if ($('p-next').classList.contains('show')) {
      if (k === KEY.ENTER) { if (!this.askWait(function () { self.playNext(); })) this.playNext(); return true; }
      if (isBackKey(k)) { this.next.dismissed = true; this.hideNext(); return true; }
    }
    if (this.menuOpen) {
      if (this.styleOpen) {
        if (isBackKey(k)) { this.closeStyle(); this.openMenu(); Nav.focus($('m-style-open')); return true; }
        if (k === KEY.LEFT || k === KEY.RIGHT) { if (Nav.valid()) Nav.current._step(k === KEY.LEFT ? -1 : 1); return true; }
      }
      if (isBackKey(k) || k === KEY.GREEN || k === KEY.YELLOW) { this.closeMenu(); return true; }
      return false; // frecce e OK li gestisce Nav dentro al menu
    }
    if (k === KEY.ENTER && Date.now() < this.okFrom) return true;
    if (k === KEY.ENTER && this.intro) { this.skipIntro(); return true; }
    switch (k) {
      case KEY.ENTER: case KEY.PLAYPAUSE: this.togglePause(); return true;
      case KEY.PLAY: if (this.state === 'paused') this.togglePause(); return true;
      case KEY.PAUSE: if (this.state === 'playing') this.togglePause(); return true;
      case KEY.LEFT: this.seekBy(-10, true); return true;
      case KEY.RIGHT: this.seekBy(10, true); return true;
      case KEY.RW: this.seekBy(-60); return true;
      case KEY.FF: this.seekBy(60); return true;
      case KEY.CH_DOWN: this.seekBy(-300); return true;
      case KEY.CH_UP: this.seekBy(300); return true;
      case KEY.UP: case KEY.GREEN: case KEY.YELLOW: this.openMenu(); return true;
      case KEY.DOWN: this.showOsd(); return true;
      case KEY.STOP: Screens.back(); return true;
      case KEY.BACK: case KEY.ESC: case KEY.BACKSPACE:
        if (!this.osdVisible()) { this.showOsd(); toast('Premi di nuovo Indietro per uscire', 2000); return true; }
        return false; // esce (Screens.back → stop)
    }
    return false;
  },

  /* ---- fine episodio / progressi ---- */
  saveProgress: function () {
    var p = this.p;
    if (!p || p.live || !this.duration || this.time < 10000) return;
    Progress.save({
      metaId: p.meta.id, type: p.type, videoId: p.videoId,
      name: p.meta.name, poster: p.meta.poster || artFor(p.meta).poster,
      background: artFor(p.meta).bg, logo: p.meta.logo || '',
      label: p.video ? epLabel(p.video) : '',
      time: Math.floor(this.time / 1000), duration: Math.floor(this.duration / 1000),
      isSeries: !!p.video, finished: this.time / this.duration > 0.92
    });
    if (this.time / this.duration >= 0.9) Refract.markWatched(p);
  },
  onEnded: function () {
    var self = this;
    if (!this.p || WaitCard.isOpen() || this.askWait(function () { self.goOn(); })) return;
    this.goOn();
  },
  goOn: function () {
    var p = this.p;
    if (!this.next.dismissed && this.playNext()) return;
    this.time = this.duration;
    this.saveProgress();
    var next = p.nextVideo, auto = !!p.auto && !this.next.dismissed && Store.get('autoNext', true);
    Screens.back();
    if (!next && Screens.top() && Screens.top().name === 'streams') Screens.back();  // film finito: torna alla scheda
    if (next) {
      var s = Screens.top();
      if (s && s.name === 'streams') {
        s.show({ meta: p.meta, video: next, type: p.type, videoId: next.id, startAt: 0, auto: auto });
        toast('Prossimo episodio: ' + epLabel(next));
      }
    }
  },

  /* ---- tracce audio / sottotitoli ---- */
  loadTracks: function () {
    this.ready = true;   // riproduzione avviata e punto di ripresa raggiunto
    var tracks = [];
    try { tracks = this.av.getTotalTrackInfo() || []; } catch (e) { Log.error('tracce', e.message); }
    this.audioTracks = []; this.subs.embedded = [];
    var video = null;
    for (var i = 0; i < tracks.length; i++) {
      var t = tracks[i], info = {};
      try { info = JSON.parse(t.extra_info); } catch (e) {}
      if (t.type === 'VIDEO' && !video) video = { codec: info.fourCC || '', w: info.Width || '', h: info.Height || '' };
      if (t.type === 'AUDIO') this.audioTracks.push({ index: t.index, lang: info.language || '', codec: info.fourCC || '', ch: info.channels || '' });
      else if (t.type === 'TEXT') this.subs.embedded.push({ index: t.index, lang: info.track_lang || info.language || '' });
    }
    Log.info('traccia video', video || 'nessuna', 'tracce audio', this.audioTracks, 'sottotitoli interni', this.subs.embedded);
    if (!video && tracks.length && this.tryNext()) return;
    if (!video && tracks.length) toast('Il TV non trova il video in questo file (codec non supportato?): prova un\'altra sorgente', 8000);
    this.autoSelect();
  },
  autoSelect: function () {
    var pref = Store.get('lang', 'ita');
    try { this.av.setSilentSubtitle(true); } catch (e) {}
    if (pref === 'off') return;
    var a = this.audioTracks.filter(function (t) { return langIs(t.lang, pref); })[0];
    if (a) { this.selectAudio(a); return; }  // audio già nella tua lingua: niente sottotitoli
    var emb = this.subs.embedded.filter(function (t) { return langIs(t.lang, pref); })[0];
    if (emb) { this.selectSub('emb:' + emb.index, true); return; }
    this.wantExternalLang = pref;  // appena arrivano i sottotitoli esterni scelgo quelli
    this.tryAutoExternal();
  },
  tryAutoExternal: function () {
    if (!this.wantExternalLang || this.subs.mode !== 'none') return;
    var pref = this.wantExternalLang;
    var ext = this.subs.external.filter(function (s) { return langIs(s.lang, pref); })[0];
    if (ext) { this.wantExternalLang = null; this.selectSub('ext:' + this.subs.external.indexOf(ext)); }
  },
  loadExternalSubs: function () {
    var p = this.p, self = this;
    Addons.subtitles(p.type, p.videoId).then(function (list) {
      if (self.p !== p) return;
      var pref = Store.get('lang', 'ita');
      self.subs.external = sortSubs(list, pref);
      Log.info('sottotitoli esterni', self.subs.external.length);
      self.tryAutoExternal();
    });
  },
  selectAudio: function (t) {
    try { this.av.setSelectTrack('AUDIO', t.index); this.currentAudio = t.index; }
    catch (e) { Log.error('audio', e.message); toast('Traccia audio non selezionabile'); }
  },
  /* auto: scelta da Salotto, non dall'utente */
  selectSub: function (key, auto) {
    var self = this, p = this.p;
    clearTimeout(this.embTimer); clearTimeout(this.trackTimer);
    this.subs.activeKey = key;
    this.subs.cues = [];
    this.subs.ready = false;
    this.lastSub = '';
    this.setSubText('');
    if (key === 'none') {
      this.subs.mode = 'none';
      try { this.av.setSilentSubtitle(true); } catch (e) {}
      return;
    }
    if (key.indexOf('emb:') === 0) {
      this.subs.mode = 'embedded';
      this.selectEmbedded(+key.slice(4), auto, 0);
      return;
    }
    var s = this.subs.external[+key.slice(4)];
    if (!s) return;
    try { this.av.setSilentSubtitle(true); } catch (e) {}
    this.subs.mode = 'external';
    fetchText(s.url).then(function (txt) {
      if (self.p !== p || self.subs.activeKey !== key) return;
      self.subs.cues = parseSubs(txt);
      Log.info('sottotitoli caricati', s.lang, self.subs.cues.length, 'righe');
      if (!self.subs.cues.length) toast('File sottotitoli vuoto o non leggibile');
    }, function (e) { Log.error('sub esterni', e.message); toast('Impossibile scaricare i sottotitoli'); });
  },
  /* Il TV può rifiutare la traccia per qualche istante e intanto manda i testi di un'altra lingua:
   * si riprova, e finché non l'accetta non si mostra niente. */
  selectEmbedded: function (index, auto, tries) {
    var self = this, p = this.p;
    try {
      this.av.setSilentSubtitle(false);
      this.av.setSelectTrack('TEXT', index);
      this.subs.ready = true;
      this.subs.logged = 0;
      Log.info('sottotitolo nel file scelto', index);
      return;
    } catch (e) { Log.error('sub interni', index, e.message); }
    if (tries < 4) {
      this.trackTimer = setTimeout(function () { if (self.p === p) self.selectEmbedded(index, auto, tries + 1); }, 1000);
      return;
    }
    this.selectSub('none');
    if (auto) { this.wantExternalLang = Store.get('lang', 'ita'); this.tryAutoExternal(); }
    else toast('Il TV non riesce a leggere questo sottotitolo: provane un altro', 5000);
  },
  updateExternalSub: function () {
    if (this.subs.mode !== 'external' || !this.subs.cues.length) return;
    var t = this.time;
    if (this.state === 'playing') { try { t = this.av.getCurrentTime(); } catch (e) {} }
    var cue = findCue(this.subs.cues, t - this.subs.offset);
    var txt = cue ? cue.t : '';
    if (txt !== this.lastSub) { this.lastSub = txt; this.setSubText(txt); }
  },
  embeddedSub: function (text, duration) {
    var self = this;
    // le prime righe finiscono nel log tecnico così come le manda il TV: servono a capire i difetti del testo
    if (text && this.subs.logged < 5) { this.subs.logged++; Log.info('testo dal TV', JSON.stringify(text)); }
    this.setSubText(cleanSub(text));
    clearTimeout(this.embTimer);
    this.embTimer = setTimeout(function () { self.setSubText(''); }, Math.max(500, +duration || 3000));
  },
  /* tutti i sottotitoli di testo passano da qui; mentre si regola l'aspetto, se nessuno parla si vede una frase di prova */
  setSubText: function (t) {
    var el = $('p-subs');
    this.subText = t;
    if (this.styleOpen && !t) t = SubStyle.SAMPLE;
    $('p-subs-t').textContent = t;
    el.style.display = t ? 'block' : 'none';
    if (t) SubStyle.apply(el);
  },

  /* ---- menu tracce ---- */
  openMenu: function () {
    this.hidePauseInfo();
    var self = this, audio = $('m-audio'), subs = $('m-subs');
    audio.innerHTML = ''; subs.innerHTML = '';
    if (!this.audioTracks.length) audio.appendChild(h('div', 'menu-empty', 'Traccia unica'));
    this.audioTracks.forEach(function (t, i) {
      var label = langName(t.lang) + (t.codec ? ' · ' + t.codec : '') + (t.ch ? ' · ' + t.ch + 'ch' : '');
      var b = makeButton(label, function () { self.selectAudio(t); self.openMenu(); }, 'menu-item');
      if (self.currentAudio === t.index || (self.currentAudio === undefined && i === 0)) b.classList.add('selected');
      audio.appendChild(b);
    });
    var look = makeButton('Aspetto dei sottotitoli', function () { self.openStyle(); }, 'menu-item');
    look.id = 'm-style-open';
    subs.appendChild(look);
    var opts = [{ key: 'none', label: 'Nessuno' }];
    this.subs.embedded.forEach(function (t) { opts.push({ key: 'emb:' + t.index, label: langName(t.lang) + ' · nel file' }); });
    var count = {}, others = false;
    this.subs.external.forEach(function (s, i) {
      var name = langName(s.lang), n = count[name] = (count[name] || 0) + 1;
      opts.push({ key: 'ext:' + i, label: name + (n > 1 ? ' ' + n : '') + ' · ' + s.source, other: s.other });
    });
    var focusEl = null;
    opts.forEach(function (o) {
      if (o.other && !others) { others = true; subs.appendChild(h('div', 'menu-offset', 'Altre lingue')); }
      var b = makeButton(o.label, function () { self.selectSub(o.key); self.closeMenu(); }, 'menu-item');
      if (o.key === self.subs.activeKey) { b.classList.add('selected'); focusEl = b; }
      subs.appendChild(b);
    });
    if (this.subs.mode === 'external') {
      var off = h('div', 'menu-offset', 'Ritardo sottotitoli: ' + (this.subs.offset / 1000).toFixed(1) + 's');
      subs.appendChild(off);
      subs.appendChild(makeButton('Anticipa 0,5 s', function () { self.subs.offset -= 500; self.openMenu(); }, 'menu-item'));
      subs.appendChild(makeButton('Ritarda 0,5 s', function () { self.subs.offset += 500; self.openMenu(); }, 'menu-item'));
    }
    var wasOpen = this.menuOpen, prevFocus = Nav.current && Nav.current.textContent;
    this.menuOpen = true;
    this.checkIntro();
    $('p-menu').classList.add('show');
    this.showOsd(true);
    Nav.setScope($('p-menu'));
    if (wasOpen && prevFocus) {
      var same = Nav.items().filter(function (el) { return el.textContent === prevFocus; })[0];
      if (same) { Nav.focus(same); return; }
    }
    if (focusEl) Nav.focus(focusEl); else Nav.first();
  },
  /* aspetto dei sottotitoli: il menu e i comandi si nascondono, così si vede il risultato sul video */
  openStyle: function () {
    var box = $('m-style');
    box.innerHTML = '';
    SubStyle.OPTIONS.forEach(function (o) {
      var b = makeButton(o.title, function () { b._step(1); }, 'menu-item style-item');
      var val = h('span', 'style-val', SubStyle.current(o).label);
      b.appendChild(val);
      b._step = function (dir) {
        SubStyle.step(o, dir);
        val.textContent = SubStyle.current(o).label;
        SubStyle.apply($('p-subs'));
      };
      box.appendChild(b);
    });
    this.styleOpen = true;
    $('p-menu').classList.remove('show');
    $('p-osd').classList.remove('show');
    $('lv-osd').classList.remove('show');
    $('screen-player').classList.remove('osd-on');
    $('p-style').classList.add('show');
    this.setSubText(this.subText);
    Nav.setScope($('p-style'));
    Nav.first();
  },
  closeStyle: function () {
    if (!this.styleOpen) return;
    this.styleOpen = false;
    $('p-style').classList.remove('show');
    this.setSubText(this.subText);
  },
  closeMenu: function () {
    if (!this.menuOpen) return;
    this.closeStyle();
    this.menuOpen = false;
    this.checkIntro();
    $('p-menu').classList.remove('show');
    Nav.blur();
    Nav.setScope($('screen-player'));
    this.showOsd();
  }
};
