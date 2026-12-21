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
    $('d-scroll').scrollTop = 0;
    Addons.meta(p.type, p.id).then(function (meta) {
      if (self.p !== p) return;
      if (!meta) { Log.info('nessun addon meta per', p.id, '— uso l\'anteprima'); meta = pv; }
      meta.id = meta.id || p.id; meta.type = meta.type || p.type; meta.name = meta.name || pv.name || p.id;
      meta.poster = meta.poster || pv.poster;
      self.render(meta);
    });
  },
  resume: function () { if (this.meta) this.render(this.meta, this.lastFocus ? this.lastFocus.getAttribute('data-k') : null); },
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
    var self = this, art = artFor(meta);
    this.meta = meta;
    this.setBg(art.bg);
    setTitle($('d-title'), meta.name, art.logo, 'd-name');
    fillChips($('d-chips'), meta);
    $('d-desc').textContent = meta.description || '';
    var cred = [];
    var cast = meta.cast || (meta.links || []).filter(function (l) { return l.category === 'Cast'; }).map(function (l) { return l.name; });
    var dir = meta.director || (meta.links || []).filter(function (l) { return l.category === 'Directors'; }).map(function (l) { return l.name; });
    if (cast && cast.length) cred.push('Con ' + cast.slice(0, 4).join(', '));
    if (dir && dir.length) cred.push('Regia di ' + [].concat(dir).slice(0, 2).join(', '));
    $('d-credits').textContent = cred.join('   ·   ');

    var actions = $('d-actions'); actions.innerHTML = '';
    var last = Progress.lastForMeta(meta.id), first = null;
    function act(b, key) {
      b.setAttribute('data-k', key);
      b._onFocus = function () { self.el.classList.remove('eps'); };
      actions.appendChild(b);
      return b;
    }
    function progressBar(b, frac) {
      var bar = h('div', 'btn-progress'), f = h('div', 'btn-progress-fill');
      f.style.width = Math.round(frac * 100) + '%';
      bar.appendChild(f); b.appendChild(bar);
    }

    if (hasEpisodes(meta)) {
      var vids = sortedVideos(meta), target = null, startAt = 0, tdur = 0;
      if (last) {
        var lv = vids.filter(function (v) { return v.id === last.videoId; })[0];
        if (lv) { if (last.finished) target = nextEpisode(meta, lv); else { target = lv; startAt = last.time; tdur = last.duration; } }
      }
      if (!target) target = vids.filter(function (v) { return (v.season || 0) > 0 && !isFuture(v); })[0] || vids[0];
      if (target) {
        first = act(makeButton((startAt ? 'Riprendi ' : 'Guarda ') + epLabel(target), function () { self.openStreams(target, startAt); }, 'primary', 'play'), 'main');
        if (startAt && tdur) progressBar(first, startAt / tdur);
      }
      $('d-series').style.display = '';
      this.renderSeasons(meta, target, prevKey);
    } else {
      $('d-series').style.display = 'none';
      var vid = (meta.behaviorHints && meta.behaviorHints.defaultVideoId) ||
        (meta.videos && meta.videos.length === 1 ? meta.videos[0].id : meta.id);
      var prog = Progress.get(vid);
      if (prog && !prog.finished) {
        first = act(makeButton('Riprendi · ' + fmtTime(prog.time), function () { self.openStreams(null, prog.time, vid); }, 'primary', 'play'), 'main');
        progressBar(first, prog.time / Math.max(1, prog.duration));
        act(makeButton('Dall\'inizio', function () { self.openStreams(null, 0, vid); }), 'start');
      } else {
        first = act(makeButton('Guarda ora', function () { self.openStreams(null, 0, vid); }, 'primary', 'play'), 'main');
      }
    }
    if (first && AutoPick.enabled()) {
      act(makeButton('Scegli la sorgente', function () {
        if (hasEpisodes(meta)) self.openStreams(target, startAt, null, true);
        else self.openStreams(null, prog && !prog.finished ? prog.time : 0, vid, true);
      }), 'pick');
    }
    if (last && !last.hidden && (last.isSeries || !last.finished)) {
      var hide = act(makeButton('Togli da Continua', function () {
        Progress.hideMeta(meta.id); toast('Tolto da Continua a guardare'); hide.parentNode.removeChild(hide); Nav.focus(first);
      }), 'hide');
    }
    // le sorgenti si cercano già adesso: quando si preme "Guarda ora" le risposte sono pronte
    clearTimeout(this.early);
    if (first && AutoPick.enabled()) this.early = setTimeout(function () {
      if (self.meta === meta && Screens.top() === self) Addons.askStreams(meta.type, target ? target.id : vid);
    }, 500);
    this.addServices(meta, first);
    if (prevKey) {
      var again = this.el.querySelector('[data-k="' + prevKey + '"]');
      if (again) { Nav.focus(again); return; }
    }
    if (first) Nav.focus(first); else Nav.first();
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
      var prog = Progress.get(v.id), future = isFuture(v);
      var it = h('div', 'ep focusable' + (future ? ' disabled' : ''));
      it.setAttribute('data-k', 'ep:' + v.id);
      var thumb = h('div', 'ep-thumb');
      thumb.appendChild(Lazy.img(v.thumbnail || art.bg));
      thumb.appendChild(h('div', 'ep-num', v.episode !== undefined ? String(v.episode) : ''));
      if (prog && prog.finished) thumb.appendChild(h('div', 'ep-done', '✓'));
      if (prog && !prog.finished) {
        var bar = h('div', 'card-progress'), fill = h('div', 'card-progress-fill');
        fill.style.width = Math.round(prog.time / Math.max(1, prog.duration) * 100) + '%';
        bar.appendChild(fill); thumb.appendChild(bar);
      }
      if (future) thumb.appendChild(h('div', 'ep-soon', 'In arrivo'));
      it.appendChild(thumb);
      it.appendChild(h('div', 'ep-title', v.title || v.name || ('Episodio ' + v.episode)));
      var sub = [];
      if (v.released) { try { sub.push(new Date(v.released).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })); } catch (e) {} }
      it.appendChild(h('div', 'ep-date', sub.join(' · ')));
      it.appendChild(h('div', 'ep-desc', v.overview || v.description || ''));
      it._onFocus = function () { self.el.classList.add('eps'); };
      it._onEnter = function () { self.openStreams(v, prog && !prog.finished ? prog.time : 0); };
      box.appendChild(it);
      if (target && target.id === v.id) box._last = it;  // scendendo, si arriva sull'episodio da guardare
    });
  },
  /* byHand: apre l'elenco delle sorgenti invece di far scegliere Salotto */
  openStreams: function (video, startAt, vid, byHand) {
    var meta = this.meta;
    Screens.push('streams', {
      meta: meta, video: video, type: meta.type, videoId: video ? video.id : vid, startAt: startAt || 0,
      auto: !byHand && AutoPick.enabled()
    });
  }
});
