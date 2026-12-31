/* Salotto — scheda film / serie. */
'use strict';

/* ================= SCHEDA FILM / SERIE ================= */
Screens.register('detail', {
  show: function (p) {
    var self = this, pv = p.preview || {};
    this.p = p; this.meta = null;
    this.el.classList.remove('eps');
    this.setBg(artFor(pv).bg);
    setTitle($('d-title'), pv.name || '', null, 'd-name');
    fillChips($('d-chips'), pv);
    $('d-desc').textContent = pv.description || '';
    $('d-credits').textContent = '';
    $('d-actions').innerHTML = '';
    $('d-actions').appendChild(h('div', 'loading-line', ''));
    $('d-seasons').innerHTML = ''; $('d-episodes').innerHTML = '';
    $('d-series').style.display = 'none';
    this.more = null; this.renderMore();
    $('d-scroll').scrollTop = 0;
    Addons.meta(p.type, p.id).then(function (meta) {
      if (self.p !== p) return;
      if (!meta) { Log.info('nessun addon meta per', p.id, '— uso l\'anteprima'); meta = pv; }
      meta.id = meta.id || p.id; meta.type = meta.type || p.type; meta.name = meta.name || pv.name || p.id;
      meta.poster = meta.poster || pv.poster;
      self.render(meta);
      self.fromRefract(meta);
      self.loadMore(meta);
    });
  },
  /* Le spunte che la serie ha già su Refract: arrivano dopo, senza spostare il fuoco */
  fromRefract: function (meta) {
    var self = this;
    Refract.importSeen(meta).then(function (n) {
      if (!n || self.meta !== meta || Screens.top() !== self) return;   // altrove: ci pensa resume()
      var cur = Nav.current, key = cur && $('d-actions').contains(cur) ? cur.getAttribute('data-k') : null;
      self.renderActions(meta, key, true);
      if (key) self.renderSeasons(meta, Seen.next(meta).video);
      else self.paintEpisodes(meta);
      toast('✓  Da Refract: ' + (n === 1 ? 'un episodio già visto' : n + ' episodi già visti'));
    }).then(null, function (e) { Log.error('refract visti', e.message); });
  },
  resume: function () {
    if (this.goingBack) { this.restore(this.goingBack); return; }
    if (this.meta) this.render(this.meta, this.lastFocus ? this.lastFocus.getAttribute('data-k') : null);
  },
  setBg: function (url) {
    var bg = $('d-bg');
    if (bg._url === url) return;
    bg._url = url;
    bg.style.backgroundImage = url ? 'url("' + url + '")' : 'none';
    bg.classList.remove('run');
    void bg.offsetWidth;   // riavvia l'animazione "Ken Burns"
    bg.classList.add('run');
  },
  render: function (meta, prevKey) {
    var art = artFor(meta);
    this.meta = meta;
    this.setBg(art.bg);
    setTitle($('d-title'), meta.name, art.logo, 'd-name');
    fillChips($('d-chips'), meta);
    $('d-desc').textContent = meta.description || '';
    var cred = [];
    function linked(cat) { return (meta.links || []).filter(function (l) { return l.category === cat; }).map(function (l) { return l.name; }); }
    var cast = meta.cast || linked('Cast'), dir = meta.director || linked('Directors');
    if (cast.length) cred.push('Con ' + cast.slice(0, 4).join(', '));
    if (dir.length) cred.push('Regia di ' + [].concat(dir).slice(0, 2).join(', '));
    $('d-credits').textContent = cred.join('   ·   ');
    this.renderActions(meta, prevKey);
  },
  /* I pulsanti e, la prima volta, gli episodi. onlyActions: dopo una spunta a mano, il fuoco resta dov'è */
  renderActions: function (meta, prevKey, onlyActions) {
    var self = this, actions = $('d-actions'); actions.innerHTML = '';
    this.renderBehind(meta);
    this.paintMore();
    var last = Progress.lastForMeta(meta.id), first = null, target = null, startAt = 0;
    function act(b, key) {
      b.setAttribute('data-k', key);
      b._onFocus = function () { self.el.classList.remove('eps'); };
      actions.appendChild(b);
      return b;
    }

    if (hasEpisodes(meta)) {
      var next = Seen.next(meta), tdur = next.duration;
      target = next.video; startAt = next.startAt;
      if (last && (onlyActions || last.next)) {
        // in pari con le uscite: in "Continua a guardare" resta l'ultimo episodio visto
        var shown = next.state === 'wait' ? this.lastSeen(meta) || target : target;
        Progress.setNext(meta.id, epLabel(shown), next.state);
        last = Progress.lastForMeta(meta.id);
      }
      if (target) {
        first = act(makeButton((startAt ? 'Riprendi ' : 'Guarda ') + epLabel(target), function () { self.openStreams(target, startAt); }, 'primary', 'play'), 'main');
        if (startAt && tdur) first.appendChild(progressBar('btn-progress', startAt / tdur));
      }
      $('d-series').style.display = '';
      if (!onlyActions) this.renderSeasons(meta, target, prevKey);
    } else {
      $('d-series').style.display = 'none';
      var vid = (meta.behaviorHints && meta.behaviorHints.defaultVideoId) ||
        (meta.videos && meta.videos.length === 1 ? meta.videos[0].id : meta.id);
      var prog = Progress.get(vid);
      if (prog && !prog.finished) {
        first = act(makeButton('Riprendi · ' + fmtTime(prog.time), function () { self.openStreams(null, prog.time, vid); }, 'primary', 'play'), 'main');
        first.appendChild(progressBar('btn-progress', prog.time / Math.max(1, prog.duration)));
        act(makeButton('Dall\'inizio', function () { self.openStreams(null, 0, vid); }), 'start');
      } else {
        first = act(makeButton('Guarda ora', function () { self.openStreams(null, 0, vid); }, 'primary', 'play'), 'main');
      }
      var seen = Seen.has(meta.id, vid);
      act(makeButton(seen ? 'Segna come non visto' : 'Segna come visto', function () {
        Seen.mark(meta.id, [vid], !seen);   // solo sul TV: i film non vanno mai su Refract
        toast(seen ? 'Segnato come non visto' : '✓  Segnato come visto');
        self.renderActions(meta, 'seen', true);
      }), 'seen');
    }
    if (first && AutoPick.enabled()) {
      act(makeButton('Scegli la sorgente', function () {
        if (hasEpisodes(meta)) self.openStreams(target, startAt, null, true);
        else self.openStreams(null, prog && !prog.finished ? prog.time : 0, vid, true);
      }), 'pick');
    }
    if (Trailer.idsOf(meta).length) act(makeButton('Trailer', function () { Trailer.open(meta); }), 'trailer');
    if (last && Progress.inContinue(last)) {
      var hide = act(makeButton('Togli da Continua', function () {
        Progress.hideMeta(meta.id); toast('Tolto da Continua a guardare'); removeEl(hide); Nav.focus(first);
      }), 'hide');
    }
    // le sorgenti si cercano già adesso: quando si preme "Guarda ora" le risposte sono pronte
    clearTimeout(this.early);
    if (first && AutoPick.enabled()) this.early = setTimeout(function () {
      if (self.meta === meta && Screens.top() === self) Addons.askStreams(meta.type, target ? target.id : vid);
    }, 500);
    this.addServices(meta, first);
    if (onlyActions && !prevKey) return;
    if (prevKey) {
      var again = this.el.querySelector('[data-k="' + prevKey + '"]');
      if (again) { Nav.focus(again); return; }
    }
    if (first) Nav.focus(first); else Nav.first();
  },
  /* Chi è seduto ed è rimasto indietro, e chi segue la serie per conto suo: qui e sulle miniature (vedi paintEpisode) */
  renderBehind: function (meta) {
    var box = $('d-behind'), series = hasEpisodes(meta), lacks = this.lacks = {};
    function add(person, text) {
      var line = h('div', 'd-behind-line');
      line.appendChild(h('i')).style.background = person.color;
      line.appendChild(h('b', '', person.name || 'La prima persona'));
      line.appendChild(document.createTextNode(' · ' + text));
      box.appendChild(line);
    }
    box.innerHTML = '';
    this.apart = series ? Together.apart(meta.id) : [];
    this.apart.forEach(function (a) { add(a.person, 'segue la serie per conto suo' + (a.last.label ? ', ultimo episodio ' + a.last.label : '')); });
    (series ? Together.behind(meta) : []).forEach(function (b) {
      var n = b.videos.length;
      add(b.person, n + (n === 1 ? ' episodio' : ' episodi') + ' da recuperare: ' + Together.ranges(meta, b.videos));
      b.videos.forEach(function (v) { (lacks[v.id] = lacks[v.id] || []).push(b.person); });
    });
  },
  /* Se il titolo è su un servizio che l'utente paga, mette per primo "Guarda su Netflix"
   * (apre l'app del TV) e ci sposta il fuoco, se nel frattempo non si è mosso. */
  addServices: function (meta, first) {
    var self = this;
    Services.lookup(meta).then(function (found) {
      if (self.meta !== meta || !found.length) return;
      var actions = $('d-actions'), before = actions.firstChild, focusIt = first && first.classList.contains('focused');
      var btns = found.map(function (f) {
        var b = makeButton('Guarda su ' + f.service.label, function () {
          toast('Apro ' + f.service.label + '…');
          Services.open(f.service, f).then(null, function (e) {
            Log.error('apertura app', e.message); toast(e.message, 5000);
          });
        }, 'primary service service-' + f.service.key, 'play');
        b.setAttribute('data-k', 'svc:' + f.service.key);
        b._onFocus = function () { self.el.classList.remove('eps'); };
        actions.insertBefore(b, before);
        return b;
      });
      if (first) first.classList.remove('primary');
      if (focusIt) Nav.focus(btns[0]);
    });
  },
  /* l'ultimo episodio uscito e visto, speciali esclusi */
  lastSeen: function (meta) {
    return sortedVideos(meta).filter(function (v) { return v.season > 0 && Seen.has(meta.id, v.id); }).pop();
  },

  /* ---------- spunte a mano: tasto ROSSO su un episodio o su una stagione ---------- */
  onKey: function (e) {
    var cur = Nav.current;
    if (WaitCard.isOpen()) return WaitCard.onKey(e);
    if (Dropdown.isOpen()) {
      if (e.keyCode === KEY.RED) { if (Nav.valid()) cur._onEnter(); return true; }   // ROSSO due volte: segna questo
      return Dropdown.onKey(e);
    }
    if (e.keyCode === KEY.UP && this.moveUp()) return true;
    if (e.keyCode !== KEY.RED || !Nav.valid() || !(cur._video || cur._season !== undefined)) return false;
    this.openSeenMenu(cur);
    return true;
  },
  hide: function () { Dropdown.close(true); WaitCard.close(true); },
  leave: function () {
    Trailer.close(); Dropdown.close(true); WaitCard.close(true);
    this.goingBack = this.trail.pop();
  },
  openSeenMenu: function (el) {
    var self = this, meta = this.meta, v = el._video, season = v ? v.season || 0 : el._season, items = [];
    function unseen(list) { return list.filter(function (x) { return !Seen.has(meta.id, x.id); }); }
    function add(label, list, on, count) { items.push({ label: label, count: count, list: list, on: on }); }
    var all = Seen.season(meta, season), left = unseen(all);
    if (v) {
      var on = !Seen.has(meta.id, v.id), before = unseen(Seen.upTo(meta, v));
      add(on ? 'Segna come visto' : 'Segna come non visto', [v], on);
      if (before.length > (on ? 1 : 0)) add('Segna come visti fino a questo', before, true, before.length);
    }
    var name = season ? 'tutta la stagione' : 'tutti gli speciali', end = season ? 'a' : 'i';
    if (left.length) add('Segna ' + name + ' come vist' + end, left, true, left.length);
    if (all.length && (v ? !left.length : left.length < all.length)) {
      add('Segna ' + name + ' come non vist' + end, all, false, all.length - left.length);
    }
    if (!items.length) return;   // stagione non ancora uscita
    Dropdown.open(el, {
      title: v ? epLabel(v) || 'Episodio' : season ? 'Stagione ' + season : 'Speciali', items: items,
      onPick: function (i) { self.markEpisodes(meta, items[i].list, items[i].on); }
    });
  },
  markEpisodes: function (meta, videos, on) {
    // a Refract va solo quello che cambia per la persona collegata, non per chi è seduto con lei
    var remote = videos.filter(function (v) { return Seen.has(meta.id, v.id, [Refract.person()]) !== on; });
    var n = Seen.mark(meta.id, videos.map(function (v) { return v.id; }), on).length;
    toast((on ? '✓  ' : '') + (n === 1 ? 'Segnato come ' : 'Segnati ' + n + ' episodi come ') + (on ? '' : 'non ') + (n === 1 ? 'visto' : 'visti'));
    this.renderActions(meta, null, true);
    this.paintEpisodes(meta);
    Refract.sync(meta, remote, on);
  },
  paintEpisodes: function (meta) {
    var eps = $('d-episodes').children;
    for (var i = 0; i < eps.length; i++) this.paintEpisode(meta, eps[i]);
  },
  /* spunta e avanzamento sulla miniatura */
  paintEpisode: function (meta, it) {
    var v = it._video, thumb = it.firstChild, prog = Progress.get(v.id);
    removeEl(thumb.querySelector('.ep-done')); removeEl(thumb.querySelector('.card-progress'));
    removeEl(thumb.querySelector('.ep-lacks'));
    removeEl(thumb.querySelector('.ep-dots'));
    var who = this.lacks[v.id], apart = this.apart.filter(function (a) { return a.has(v); });
    if (apart.length) {
      var dots = thumb.appendChild(h('div', 'card-dots ep-dots'));
      apart.forEach(function (a) { dots.appendChild(h('i')).style.background = a.person.color; });
    }
    if (who) {
      var tag = h('div', 'ep-lacks');
      who.forEach(function (p) { tag.appendChild(h('i')).style.background = p.color; });
      tag.appendChild(document.createTextNode('Da recuperare'));
      thumb.appendChild(tag);
    }
    if (Seen.has(meta.id, v.id)) thumb.appendChild(h('div', 'ep-done', '✓'));
    if (prog && !prog.finished && prog.time) thumb.appendChild(progressBar('card-progress', prog.time / Math.max(1, prog.duration)));
  },
  renderSeasons: function (meta, target, prevKey) {
    var self = this, box = $('d-seasons');
    box.innerHTML = '';
    setTransform(box, 'translate3d(0,0,0)');
    var seasons = [];
    sortedVideos(meta).forEach(function (v) { var s = v.season || 0; if (seasons.indexOf(s) < 0) seasons.push(s); });
    var cur = target ? (target.season || 0) : seasons[0];
    if (prevKey && /^season:/.test(prevKey)) cur = +prevKey.slice(7);
    else if (prevKey && /^ep:/.test(prevKey)) {
      var pv = (meta.videos || []).filter(function (v) { return v.id === prevKey.slice(3); })[0];
      if (pv) cur = pv.season || 0;
    }
    seasons.forEach(function (s) {
      var b = makeButton(s === 0 ? 'Speciali' : 'Stagione ' + s, null, 'season');
      b.setAttribute('data-k', 'season:' + s);
      b._season = s;
      b._onFocus = function () { self.el.classList.add('eps'); if (self.season !== s) self.renderEpisodes(meta, s); };
      b._onEnter = function () { var e = $('d-episodes').querySelector('.focusable'); if (e) Nav.focus(e); };
      box.appendChild(b);
    });
    this.season = null;
    this.renderEpisodes(meta, cur, target);
  },
  renderEpisodes: function (meta, season, target) {
    var self = this, box = $('d-episodes'), art = artFor(meta);
    this.season = season;
    box.innerHTML = '';
    setTransform(box, 'translate3d(0,0,0)');
    box._last = null;
    var btns = $('d-seasons').children;
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('selected', btns[i].getAttribute('data-k') === 'season:' + season);
    sortedVideos(meta).filter(function (v) { return (v.season || 0) === season; }).forEach(function (v) {
      var future = isFuture(v);
      var it = h('div', 'ep focusable' + (future ? ' disabled' : ''));
      it.setAttribute('data-k', 'ep:' + v.id);
      it._video = v;
      var thumb = h('div', 'ep-thumb');
      thumb.appendChild(Lazy.img(v.thumbnail || art.bg));
      thumb.appendChild(h('div', 'ep-num', v.episode !== undefined ? String(v.episode) : ''));
      if (future) thumb.appendChild(h('div', 'ep-soon', 'In arrivo'));
      it.appendChild(thumb);
      self.paintEpisode(meta, it);
      it.appendChild(h('div', 'ep-title', v.title || v.name || ('Episodio ' + v.episode)));
      var date = '';
      if (v.released) { try { date = new Date(v.released).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) {} }
      it.appendChild(h('div', 'ep-date', date));
      it.appendChild(h('div', 'ep-desc', v.overview || v.description || ''));
      it._onFocus = function () { self.el.classList.add('eps'); };
      it._onEnter = function () {
        var prog = Progress.get(v.id);
        self.openStreams(v, prog && !prog.finished ? prog.time : 0);
      };
      box.appendChild(it);
      if (target && target.id === v.id) box._last = it;  // scendendo, si arriva sull'episodio da guardare
    });
  },
  /* ---------- saga e titoli simili (vedi Related) ---------- */
  /* Arrivano dopo, sotto a tutto il resto: niente si sposta */
  loadMore: function (meta) {
    var self = this;
    Related.load(meta).then(function (more) {
      if (!more || self.meta !== meta) return;
      self.more = more;
      self.renderMore();
      if (more.saga || more.similar.length) Related.learn(function () { self.paintMore(); });
    }).then(null, function (e) { Log.info('titoli simili', meta.id, e.message); });
  },
  renderMore: function () {
    var self = this, box = $('d-more'), more = this.more;
    function add(title, sub, items) {
      var row = makeRow(title);
      if (sub) row.firstChild.appendChild(h('span', '', sub));
      row._inner.setAttribute('data-lane', '');
      items.forEach(function (it) { row._inner.appendChild(self.moreCard(it)); });
      box.appendChild(row);
    }
    box.innerHTML = '';
    if (!more) return;
    if (more.saga) add('Saga', (more.saga.name ? more.saga.name + ' · ' : '') + more.saga.items.length + ' film, in ordine di uscita', more.saga.items);
    if (more.similar.length) add('Titoli simili', '', more.similar);
    this.paintMore();
  },
  moreCard: function (it) {
    var self = this, here = it.key === this.more.key;
    var c = makeCard({ name: it.name, poster: it.poster, badge: here ? 'Sei qui' : it.soon ? 'In arrivo' : '' }, function () {
      if (here) self.toActions(); else self.openRelated(it, c);
    });
    if (here) c.classList.add('here');
    c.setAttribute('data-k', 'more:' + it.key);
    c._it = it;
    c._onFocus = function () { if (hasEpisodes(self.meta)) self.el.classList.add('eps'); };
    c.appendChild(h('div', 'card-name', it.name));
    c.appendChild(h('div', 'card-year', it.year));
    return c;
  },
  /* i segni dei visti: la spunta se il film l'hanno visto tutti i presenti, altrimenti i colori di chi l'ha visto */
  paintMore: function () {
    if (!this.more) return;
    var cards = $('d-more').querySelectorAll('.card'), marks = Related.marks();
    for (var i = 0; i < cards.length; i++) {
      var it = cards[i]._it, box = cards[i].firstChild, m = marks[it.key];
      removeEl(box.querySelector('.ep-done')); removeEl(box.querySelector('.card-dots')); removeEl(box.querySelector('.started'));
      if (!m) continue;
      if (it.type !== 'movie') {
        if (!box.querySelector('.card-badge')) box.appendChild(h('div', 'card-badge started', 'Iniziata'));
      } else if (m.all) box.appendChild(h('div', 'ep-done', '✓'));
      else {
        var dots = box.appendChild(h('div', 'card-dots'));
        m.who.map(People.get, People).forEach(function (p) { dots.appendChild(h('i')).style.background = p.color; });
      }
    }
  },
  toActions: function () {
    var b = $('d-actions').querySelector('.focusable');
    if (b) Nav.focus(b);
    $('d-scroll').scrollTop = 0;
  },
  /* risalendo ai pulsanti, da dovunque, la scheda torna com'era all'apertura */
  moveUp: function () {
    if (!Nav.valid() || $('d-actions').contains(Nav.current)) return false;
    Nav.move('up');
    if ($('d-actions').contains(Nav.current)) $('d-scroll').scrollTop = 0;
    return true;
  },
  /* La scheda è una sola: prima di aprirne un'altra si mette da parte questa, e Indietro la ritrova (restore) */
  trail: [], goingBack: null, opening: null,
  openRelated: function (it, card) {
    var self = this, meta = this.meta;
    if (this.opening === card) return;
    this.opening = card;
    function still() { return self.opening === card && self.meta === meta && Screens.top() === self && Nav.current === card; }
    Related.imdb(it).then(function (id) {
      var ok = still();
      if (self.opening === card) self.opening = null;
      if (!ok) return;   // nel frattempo ci si è spostati
      if (!id) { toast('Di questo titolo non c\'è la scheda'); return; }
      self.trail.push({
        p: self.p, meta: meta, more: self.more, key: card.getAttribute('data-k'),
        season: self.season, scroll: $('d-scroll').scrollTop
      });
      it.preview.id = id;
      Screens.push('detail', { type: it.type, id: id, preview: it.preview });
    }).then(null, function (e) {
      var ok = still();
      if (self.opening === card) self.opening = null;
      Log.error('titolo simile', it.key, e.message);
      if (ok) toast('La scheda non si apre: ' + e.message);
    });
  },
  restore: function (was) {
    this.goingBack = null;
    this.p = was.p; this.meta = was.meta; this.more = was.more;
    this.el.classList.toggle('eps', !!hasEpisodes(was.meta));
    this.renderMore();   // prima, così render ritrova la locandina da cui si era partiti
    this.render(was.meta, was.key);
    if (hasEpisodes(was.meta) && was.season !== null && was.season !== this.season) this.renderEpisodes(was.meta, was.season);
    $('d-scroll').scrollTop = was.scroll;
  },
  /* "Aspettami": si sta per andare avanti senza qualcuno. args: quelli di openStreams, per proseguire */
  askWait: function (meta, video, ids, args) {
    var self = this, people = ids.map(People.get, People), again = Together.rewatch(meta, ids);
    var actions = [{ label: 'Aspetta' }, { label: 'Guarda lo stesso', onPick: function () {
      Together.agree(meta.id, ids);
      self.openStreams.apply(self, args);
    } }];
    if (again) actions.push({ label: 'Rivedi un episodio', onPick: function () { self.goToEpisode(meta, again); } });
    WaitCard.open({
      people: people, title: 'Aspettare ' + People.names(people) + '?',
      text: 'State guardando insieme "' + meta.name + '": ' + People.names(people) + (people.length > 1 ? ' non hanno' : ' non ha') + ' ancora visto ' + epLabel(video) + '.',
      actions: actions
    });
  },
  goToEpisode: function (meta, video) {
    this.renderEpisodes(meta, video.season || 0, video);
    var eps = $('d-episodes').children;
    for (var i = 0; i < eps.length; i++) if (eps[i]._video.id === video.id) Nav.focus(eps[i]);
  },
  /* byHand: apre l'elenco delle sorgenti invece di far scegliere Salotto */
  openStreams: function (video, startAt, vid, byHand) {
    var meta = this.meta, away = video ? Together.missing(meta.id, video.id) : [];
    if (away.length) { this.askWait(meta, video, away, arguments); return; }
    Screens.push('streams', {
      meta: meta, video: video, type: meta.type, videoId: video ? video.id : vid, startAt: startAt || 0,
      auto: !byHand && AutoPick.enabled()
    });
  }
});
