/* Salotto — scelta della sorgente. */
'use strict';

/* ================= SORGENTI ================= */
function fmtSpeed(bps) {
  return bps >= 1048576 ? (bps / 1048576).toFixed(1).replace('.', ',') + ' MB/s' : Math.round(bps / 1024) + ' KB/s';
}

Screens.register('streams', {
  show: function (p) {
    var self = this, token = {}, art = artFor(p.meta);
    this.stale = null;
    this.p = p; this.token = token; this.autoFocus = true; this.playable = 0;
    this.items = []; this.total = 0; this.done = false; this.lastItem = null;
    AutoPlay.reset();
    $('s-bg').style.backgroundImage = art.bg ? 'url("' + art.bg + '")' : 'none';
    var poster = $('s-poster'); poster.innerHTML = '';
    if (art.poster) poster.appendChild(Lazy.img(art.poster));
    $('s-title').textContent = p.meta.name;
    var sub = [];
    if (p.video) sub.push(epLabel(p.video) + ((p.video.title || p.video.name) ? '  ' + (p.video.title || p.video.name) : ''));
    if (p.startAt) sub.push('riprende da ' + fmtTime(p.startAt));
    $('s-sub').textContent = sub.join('   ·   ');
    var list = $('s-list');
    list.innerHTML = ''; list.scrollTop = 0;
    this.good = h('div'); this.bad = h('div', 'unsupported');
    this.empty = h('div', 's-empty');
    list.appendChild(this.empty); list.appendChild(this.good); list.appendChild(this.bad);
    Dropdown.close(true);
    Nav.blur();
    StreamFilter.resetAddons();
    this.sel = StreamFilter.load();
    this.buildBar();
    $('s-status').innerHTML = '<span class="dots"><i></i><i></i><i></i></span> Cerco le sorgenti…';
    StreamServer.probe(15000);   // aggiorna l'avviso "PC spento" sulle sorgenti torrent
    var last = this.last = Store.get('lastStream.' + p.meta.id, null);
    if (p.auto) AutoPlay.open(this);
    Addons.streams(p.type, p.videoId, function (addon, streams) {
      if (self.token !== token) return;
      if (streams.length) StreamFilter.addAddon(addon.manifest.id, addon.manifest.name);
      streams.forEach(function (s) {
        var it = self.makeItem(addon, s, p);
        it._f.n = self.total++;
        self.items.push(it);
        if (it.classList.contains('disabled')) { self.bad.appendChild(it); return; }
        self.good.appendChild(it);
        self.playable++;
        if (last && last.addon === addon.manifest.id && last.name === (s.name || '')) { it.classList.add('last-used'); self.lastItem = it; }
      });
      self.apply(false);
      if (self.autoFocus && !AutoPlay.isOpen()) {
        var want = self.lastItem && self.lastItem.style.display !== 'none' ? self.lastItem : null;
        if (want) { Nav.focus(want); self.autoFocus = false; }
        else if (!Nav.valid()) self.focusList();
      }
      AutoPlay.onStreams();
    }).then(function (count) {
      if (self.token !== token) return;
      self.done = true;
      if (!count) $('s-status').textContent = 'Nessun addon installato fornisce sorgenti per questo titolo. Aggiungine uno in Impostazioni.';
      else self.apply(false);
      AutoPlay.onStreams();
    });
  },
  resume: function () { if (this.stale) this.show(this.stale); else this.rate(); },   // una che si blocca non è più "consigliata"
  onKey: function (e) {
    if (AutoPlay.isOpen()) {   // OK sul bottone e Indietro seguono la strada normale
      if (e.keyCode === KEY.RED || e.keyCode === KEY.DOWN) { AutoPlay.manual(); return true; }
      return e.keyCode >= 37 && e.keyCode <= 40;
    }
    if (Dropdown.onKey(e)) return true;
    if (e.keyCode >= 37 && e.keyCode <= 40) this.autoFocus = false;
    // salendo dall'elenco si torna sul filtro usato per ultimo, non su quello più vicino
    if (e.keyCode === KEY.UP && Nav.valid() && $('s-list').contains(Nav.current)) {
      var prev = this.lastChip;
      if (Nav.move('up') && Nav.current.classList.contains('fchip')) {
        var to = prev && prev.offsetParent !== null ? prev : Nav.items().filter(function (x) { return x.classList.contains('fchip'); })[0];
        if (to) Nav.focus(to);
      }
      return true;
    }
    // ROSSO: durante il caricamento di un torrent lo annulla (e resti sulla lista), altrimenti azzera i filtri
    if (e.keyCode === KEY.RED && this.warming) { this.cancelWarm(); return true; }
    if (e.keyCode === KEY.RED && StreamFilter.activeCount(this.sel)) { this.resetFilters(); return true; }
    return false;
  },
  leave: function () { this.token = null; AutoPlay.close(); this.cancelWarm(); Dropdown.close(true); },
  hide: function () { AutoPlay.close(); this.cancelWarm(); Dropdown.close(true); },

  /* ---------- barra dei filtri ---------- */
  buildBar: function () {
    var self = this, bar = $('s-filters');
    bar.innerHTML = '';
    this.chips = {};
    this.lastChip = null;
    STREAM_FILTERS.concat([{ id: 'sort', label: 'Ordina' }]).forEach(function (g) {
      var c = h('div', 'fchip focusable' + (g.id === 'sort' ? ' sort' : ''));
      c.appendChild(h('span', 'fc-k', g.label));
      c._v = h('span', 'fc-v');
      c.appendChild(c._v);
      c.style.display = 'none';
      c._onEnter = function () { self.openMenu(g.id, c); };
      c._onFocus = function () { self.lastChip = c; };
      bar.appendChild(c);
      self.chips[g.id] = c;
    });
    var reset = h('div', 'fchip reset focusable');
    reset.appendChild(h('span', 'fc-x', '✕'));
    reset.appendChild(h('span', 'fc-v', 'Azzera filtri'));
    reset._onEnter = function () { self.resetFilters(); };
    reset.style.display = 'none';
    bar.appendChild(reset);
    this.chips._reset = reset;
  },
  feats: function (playableOnly) {
    var out = [];
    this.items.forEach(function (it) { if (!playableOnly || !it.classList.contains('disabled')) out.push(it._f); });
    return out;
  },
  updateBar: function () {
    var self = this, sel = this.sel, feats = this.feats(true), all = StreamFilter.counts(feats, {});
    STREAM_FILTERS.forEach(function (g) {
      var c = self.chips[g.id], o = sel[g.id] ? StreamFilter.option(g.id, sel[g.id]) : null;
      // il gruppo serve solo se almeno un'opzione separa davvero le sorgenti
      var useful = g.options.some(function (x) { return all[g.id][x.id] > 0 && all[g.id][x.id] < feats.length; });
      if (g.id === 'addon') useful = g.options.length > 1;
      c.style.display = useful || o ? '' : 'none';
      c._v.textContent = o ? o.label : self.allLabel(g.id);
      c.classList.toggle('on', !!o);
    });
    var sc = this.chips.sort, so = this.sortId();
    sc.style.display = feats.length > 1 ? '' : 'none';
    STREAM_SORTS.forEach(function (x) { if (x.id === so) sc._v.textContent = x.label; });
    sc.classList.toggle('on', so !== 'addon');
    this.chips._reset.style.display = StreamFilter.activeCount(sel) ? '' : 'none';
  },
  allLabel: function (gid) { return gid === 'q' || gid === 'lang' || gid === 'addon' || gid === 'compat' ? 'Tutte' : 'Tutti'; },
  sortId: function () {
    var s = this.sel.sort;
    return STREAM_SORTS.some(function (x) { return x.id === s; }) ? s : 'addon';
  },
  openMenu: function (gid, chip) {
    var self = this, items = [], ids = [];
    if (gid === 'sort') {
      STREAM_SORTS.forEach(function (x) { items.push({ label: x.label, selected: x.id === self.sortId() }); ids.push(x.id); });
      Dropdown.open(chip, { title: 'Ordina', items: items, onPick: function (i) { self.pick('sort', ids[i]); } });
      return;
    }
    var g = StreamFilter.group(gid), feats = this.feats(true);
    var faceted = StreamFilter.counts(feats, this.sel)[gid], global = StreamFilter.counts(feats, {})[gid];
    var cur = this.sel[gid] && StreamFilter.option(gid, this.sel[gid]) ? this.sel[gid] : null;
    items.push({ label: this.allLabel(gid), count: faceted._all, selected: !cur });
    ids.push(null);
    g.options.forEach(function (o, i) {
      if (!global[o.id] && o.id !== cur) return;
      items.push({ label: o.label, count: faceted[o.id], selected: o.id === cur, dim: !faceted[o.id], sep: i === 0 });
      ids.push(o.id);
    });
    Dropdown.open(chip, { title: g.label, items: items, onPick: function (i) { self.pick(gid, ids[i]); } });
  },
  pick: function (gid, val) {
    if (val) this.sel[gid] = val;
    else if (gid === 'compat') this.sel.compat = 'all';   // scelta esplicita: altrimenti tornerebbe "Solo compatibili"
    else delete this.sel[gid];
    StreamFilter.save(this.sel);
    this.apply(true);
  },
  resetFilters: function () {
    var keep = this.sel.sort;
    this.sel = { compat: 'all' };
    if (keep) this.sel.sort = keep;
    StreamFilter.save(this.sel);
    this.apply(true);
    if (!Nav.valid() || Nav.current === this.chips._reset) this.focusList();
    toast('Filtri azzerati', 1500);
  },
  focusList: function () {
    var first = null, kids = this.good.children;
    for (var i = 0; i < kids.length && !first; i++) if (kids[i].style.display !== 'none') first = kids[i];
    if (first) Nav.focus(first);
    else if (this.empty._btn && this.empty.style.display !== 'none') Nav.focus(this.empty._btn);
  },

  /* tornando all'elenco dalla scelta automatica: fuoco sulla sorgente provata, o sulla consigliata */
  focusBest: function (it) {
    this.autoFocus = false;
    var want = [it, this.bestItem, this.lastItem].filter(function (x) { return x && x.style.display !== 'none'; })[0];
    if (want) Nav.focus(want);
    else { this.focusList(); if (!Nav.valid()) Nav.first(); }
  },
  /* punteggio di ogni sorgente e segno "consigliata" sulla migliore */
  rate: function () {
    var ctx = AutoPlay.context(this), best;
    this.items.forEach(function (it) { it._f.points = AutoPick.eligible(it._f, ctx) ? AutoPick.score(it._f, ctx) : -1000; });
    best = AutoPlay.pick(this, ctx);
    if (this.bestItem && this.bestItem !== best) this.bestItem.classList.remove('best');
    if (best) { best.classList.add('best'); best._why.textContent = AutoPick.why(best._f, ctx).join('  ·  '); }
    this.bestItem = best;
  },

  /* mostra/nasconde e ordina le sorgenti secondo i filtri; "user" = cambio fatto ora dall'utente */
  apply: function (user) {
    var self = this, sel = this.sel, shown = 0, shownBad = 0, vis = [];
    this.items.forEach(function (it) {
      var ok = StreamFilter.matches(it._f, sel);
      it.style.display = ok ? '' : 'none';
      if (!ok) return;
      if (it.classList.contains('disabled')) shownBad++;
      else { shown++; vis.push(it); }
    });
    this.rate();
    // ordinamento delle sorgenti riproducibili
    var goods = [];
    for (var i = 0; i < this.good.children.length; i++) goods.push(this.good.children[i]);
    var cmp = StreamFilter.compare(this.sortId());
    var sorted = goods.slice().sort(function (a, b) { return cmp(a._f, b._f); });
    var moved = sorted.some(function (it, j) { return it !== goods[j]; });
    if (moved) sorted.forEach(function (it) { self.good.appendChild(it); });
    // animazione d'ingresso a cascata per quelle visibili
    if (user || moved) {
      sorted.filter(function (it) { return it.style.display !== 'none'; }).forEach(function (it, j) {
        it.style.animationDelay = Math.min(j, 12) * 35 + 'ms';
        it.style.animation = 'none';
        void it.offsetWidth;
        it.style.animation = '';
      });
    } else {
      vis.forEach(function (it, j) { if (!it._anim) { it._anim = true; it.style.animationDelay = Math.min(j, 12) * 40 + 'ms'; } });
    }
    this.updateBar();
    this.renderEmpty(shown);
    this.renderStatus(shown, shownBad);
    if (user) $('s-list').scrollTop = 0;
    if (!Dropdown.isOpen() && Nav.current && !Nav.valid()) {
      this.focusList();
      if (!Nav.valid()) Nav.first();
    } else if (Nav.current && Nav.valid()) ensureVisible(Nav.current);
  },
  renderEmpty: function (shown) {
    var self = this, e = this.empty, hidden = this.playable - shown;
    if (shown || !hidden) { e.style.display = 'none'; e.innerHTML = ''; e._btn = null; return; }
    if (e._btn) { e._n.textContent = this.emptyText(hidden); e.style.display = ''; return; }
    e.innerHTML = '';
    e.style.display = '';
    e.appendChild(h('div', 's-empty-t', 'Nessuna sorgente con questi filtri'));
    e._n = h('div', 's-empty-d', this.emptyText(hidden));
    e.appendChild(e._n);
    e._btn = makeButton('Azzera filtri', function () { self.resetFilters(); }, 'small');
    e.appendChild(e._btn);
  },
  emptyText: function (hidden) {
    return hidden + (hidden === 1 ? ' sorgente nascosta' : ' sorgenti nascoste') + '. Cambia un filtro qui sopra o premi il tasto ROSSO per vederle tutte.';
  },
  renderStatus: function (shown, shownBad) {
    var status = $('s-status'), bads = this.total - this.playable, active = StreamFilter.activeCount(this.sel);
    status.innerHTML = '';
    if (!this.done) { var d = h('span', 'dots'); d.innerHTML = '<i></i><i></i><i></i>'; status.appendChild(d); status.appendChild(document.createTextNode(' ')); }
    var txt;
    if (!this.playable) txt = this.done ? 'Nessuna sorgente riproducibile' : 'Cerco…';
    else if (active) txt = shown + ' di ' + this.playable + ' sorgenti pronte';
    else txt = this.playable + ' sorgenti pronte';
    if (bads && (!active || shownBad)) txt += '  ·  ' + (active ? shownBad + ' di ' : '') + bads + ' non supportate (in fondo)';
    if (!this.done) txt += '  ·  ancora in ricerca';
    status.appendChild(document.createTextNode(txt));
    if (this.items.some(function (it) { return it._f.kind === 'torrent' && !it.classList.contains('disabled'); })) {
      status.appendChild(h('span', 's-pcnote', 'PC spento: i torrent non partono'));
    }
    if (active) status.appendChild(h('span', 's-fhint', active + (active === 1 ? ' filtro attivo' : ' filtri attivi') + ' · ROSSO azzera'));
  },
  cancelWarm: function () { if (this.warming) { this.warming.cancel(); this.warming = null; toast('Annullato', 1200); } },
  makeItem: function (addon, s, p) {
    var self = this, torrent = StreamServer.isTorrent(s) && !StreamServer.isHttp(s), playable = StreamServer.canPlay(s);
    var it = h('div', 'stream focusable' + (playable ? '' : ' disabled') + (torrent && playable ? ' needs-pc' : ''));
    var left = h('div', 's-left');
    left.appendChild(h('div', 's-addon', addon.manifest.name || ''));
    left.appendChild(h('div', 's-name', s.name || ''));
    var right = h('div', 's-right');
    var txt = AutoPick.text(s), f = AutoPick.describe(addon, s);
    it._f = f;
    it._stream = s;
    it._addonName = addon.manifest.name || '';
    it._why = h('div', 's-why');
    var tags = h('div', 's-tags');
    streamTags(txt).forEach(function (t) { tags.appendChild(pill(t[0], 'tag ' + t[1])); });
    if (torrent && playable) tags.appendChild(pill('Torrent', 'tag size'));
    right.appendChild(tags);
    right.appendChild(it._why);
    right.appendChild(h('div', 's-desc', s.title || s.description || ''));
    var warns = [];
    if (!playable) warns.push(s.infoHash ? 'Torrent: imposta il server di streaming in Impostazioni' : s.ytId ? 'Video YouTube' : s.externalUrl ? 'Link esterno' : 'Formato non supportato');
    if (f.badAudio) warns.push((/true-?hd/i.test(txt) && !/\bDTS\b/i.test(txt) ? 'audio TrueHD' : 'audio DTS') + ': il TV potrebbe restare muto');
    if (f.dv && !f.hdr) warns.push('solo Dolby Vision: colori sbagliati');
    if (f.av1) warns.push('AV1 non è supportato da questo TV');
    if (s.behaviorHints && s.behaviorHints.proxyHeaders) warns.push('richiede header speciali');
    if (warns.length) right.appendChild(h('div', 's-warn', '⚠  ' + warns.join('  ·  ')));
    if (torrent && playable) right.appendChild(h('div', 's-pcoff', 'Il PC di casa è spento: accendilo per guardare questa sorgente'));
    it.appendChild(left); it.appendChild(right);
    /* auto: l'ha scelta Salotto, quindi il player può passare da solo a un'altra */
    function play(auto) {
      var used = { addon: f.addon, name: f.name, binge: f.binge || null, key: f.key };
      // quello che si sceglie a mano vale anche per i prossimi episodi
      used.manual = !auto || !!(self.last && self.last.manual && AutoPick.sameAsLast(f, self.last));
      self.last = { addon: used.addon, name: used.name, binge: used.binge, manual: used.manual };
      Store.set('lastStream.' + p.meta.id, self.last);
      Screens.push('player', {
        url: StreamServer.playUrl(s), title: p.meta.name,
        subtitle: p.video ? epLabel(p.video) + '  ' + (p.video.title || p.video.name || '') : (p.meta.releaseInfo || ''),
        meta: p.meta, video: p.video, type: p.type, videoId: p.videoId, startAt: p.startAt || 0,
        nextVideo: p.video ? nextEpisode(p.meta, p.video) : null,
        stream: used, auto: auto ? AutoPlay.hooks(self, it) : null
      });
    }
    /* torrent: prima controllo che il PC sia acceso (risultato recente o verifica da 3 s),
     * se è spento mostro la schermata "PC spento" che, appena risponde, fa ripartire da qui */
    function checkThenPlay() {
      if (self.warming || self.checking) return;
      var token = self.token;
      self.checking = true;
      StreamServer.probe(15000).then(function (st) {
        self.checking = false;
        if (self.token !== token || Screens.top() !== self) return;
        if (st === 'offline') PcAlert.open({ onOnline: function () { if (self.token === token) warmThenPlay(); } });
        else warmThenPlay();
      });
    }
    /* poi faccio partire il download sul server e apro il player */
    function warmThenPlay() {
      if (self.warming) return;
      var token = self.token, w = StreamServer.warm(s, function (st) {
        toast('Collego il torrent…  ' + st.peers + ' peer' + (st.speed ? '  ·  ' + fmtSpeed(st.speed) : '') + '   ·   ROSSO annulla', 95000);
      }, 0, p.video);
      self.warming = w;
      toast('Collego il torrent…   ·   ROSSO annulla', 95000);
      w.then(function () {
        if (self.warming !== w || self.token !== token) return;
        self.warming = null;
        toast('Avvio…', 1500);
        play();
      }, function (e) {
        if (self.warming !== w) return;
        self.warming = null;
        Log.error('torrent', e.message);
        if (e.message === 'annullato') return;
        if (StreamServer.isOffline()) { $('toast').classList.remove('show'); PcAlert.open({ onOnline: function () { if (self.token === token) warmThenPlay(); } }); }
        else toast('Il torrent non parte: ' + e.message, 6000);
      });
    }
    it._play = play;
    if (playable) it._onEnter = torrent ? checkThenPlay : function () { play(); };
    return it;
  }
});
