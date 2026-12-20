/* Salotto — scelta della sorgente. */
'use strict';

/* ================= SORGENTI ================= */
function streamTags(txt) {
  var t = [];
  var res = /2160p|\b4k\b|\buhd\b/i.test(txt) ? '4K' : /1080p/i.test(txt) ? '1080p' : /720p/i.test(txt) ? '720p' : /480p|\bsd\b/i.test(txt) ? 'SD' : null;
  if (res) t.push([res, 'q' + (res === '4K' ? ' q4k' : '')]);
  if (/hdr10\+|hdr10plus/i.test(txt)) t.push(['HDR10+', 'hdr']);
  else if (/\bhdr/i.test(txt)) t.push(['HDR', 'hdr']);
  if (/\b(dv|dovi|dolby ?vision)\b/i.test(txt)) t.push(['Dolby Vision', 'dv']);
  if (/hevc|x265|h\.?265/i.test(txt)) t.push(['HEVC', 'cod']);
  else if (/x264|h\.?264|\bavc\b/i.test(txt)) t.push(['H.264', 'cod']);
  if (/\bav1\b/i.test(txt)) t.push(['AV1', 'warn']);
  if (/atmos/i.test(txt)) t.push(['Atmos', 'aud']);
  else if (/\bddp|dd\+|e-?ac-?3/i.test(txt)) t.push(['DD+', 'aud']);
  else if (/\bac-?3\b|\bdd\b|5\.1/i.test(txt)) t.push(['5.1', 'aud']);
  var sz = txt.match(/(\d+(?:[.,]\d+)?)\s?(GB|MB)\b/i);
  if (sz) t.push([sz[1].replace(',', '.') + ' ' + sz[2].toUpperCase(), 'size']);
  if (/\bita\b|italian|🇮🇹/i.test(txt)) t.push(['ITA', 'lang']);
  return t;
}

function fmtSpeed(bps) {
  return bps >= 1048576 ? (bps / 1048576).toFixed(1).replace('.', ',') + ' MB/s' : Math.round(bps / 1024) + ' KB/s';
}

Screens.register('streams', {
  show: function (p) {
    var self = this, token = {}, art = artFor(p.meta);
    this.stale = null;
    this.p = p; this.token = token; this.autoFocus = true; this.playable = 0;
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
    var good = h('div'), bad = h('div', 'unsupported');
    list.appendChild(good); list.appendChild(bad);
    Nav.blur();
    var status = $('s-status');
    status.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> Cerco le sorgenti…';
    var last = Store.get('lastStream.' + p.meta.id, null), total = 0;
    function update(done) {
      var bads = total - self.playable;
      status.innerHTML = '';
      if (!done) { var d = h('span', 'dots'); d.innerHTML = '<i></i><i></i><i></i>'; status.appendChild(d); status.appendChild(document.createTextNode(' ')); }
      status.appendChild(document.createTextNode(
        (self.playable ? self.playable + ' sorgenti pronte' : (done ? 'Nessuna sorgente riproducibile' : 'Cerco…')) +
        (bads ? '  ·  ' + bads + ' non supportate (in fondo)' : '') + (done ? '' : '  ·  ancora in ricerca')));
    }
    var idx = 0;
    Addons.streams(p.type, p.videoId, function (addon, streams) {
      if (self.token !== token) return;
      streams.forEach(function (s) {
        var it = self.makeItem(addon, s, p);
        total++;
        if (it.classList.contains('disabled')) { bad.appendChild(it); return; }
        it.style.animationDelay = Math.min(idx++, 12) * 40 + 'ms';
        good.appendChild(it);
        self.playable++;
        if (self.autoFocus) {
          var isLast = last && last.addon === addon.manifest.id && last.name === (s.name || '');
          if (!Nav.valid() || isLast) Nav.focus(it);
          if (isLast) { self.autoFocus = false; it.classList.add('last-used'); }
        }
      });
      update(false);
    }).then(function (count) {
      if (self.token !== token) return;
      if (!count) status.textContent = 'Nessun addon installato fornisce sorgenti per questo titolo. Aggiungine uno in Impostazioni.';
      else update(true);
    });
  },
  resume: function () { if (this.stale) this.show(this.stale); },
  onKey: function (e) {
    if (e.keyCode >= 37 && e.keyCode <= 40) this.autoFocus = false;
    return false;
  },
  leave: function () { this.token = null; this.cancelWarm(); },
  hide: function () { this.cancelWarm(); },
  cancelWarm: function () { if (this.warming) { this.warming.cancel(); this.warming = null; toast('Annullato', 1200); } },
  makeItem: function (addon, s, p) {
    var self = this, torrent = StreamServer.isTorrent(s) && !StreamServer.isHttp(s), playable = StreamServer.canPlay(s);
    var it = h('div', 'stream focusable' + (playable ? '' : ' disabled'));
    var left = h('div', 's-left');
    left.appendChild(h('div', 's-addon', addon.manifest.name || ''));
    left.appendChild(h('div', 's-name', s.name || ''));
    var right = h('div', 's-right');
    var txt = (s.name || '') + ' ' + (s.title || s.description || '') + ' ' + ((s.behaviorHints && s.behaviorHints.filename) || '');
    var tags = h('div', 's-tags');
    streamTags(txt).forEach(function (t) { tags.appendChild(pill(t[0], 'tag ' + t[1])); });
    if (torrent && playable) tags.appendChild(pill('Torrent', 'tag size'));
    right.appendChild(tags);
    right.appendChild(h('div', 's-desc', s.title || s.description || ''));
    var warns = [];
    if (!playable) warns.push(s.infoHash ? 'Torrent: imposta il server di streaming in Impostazioni' : s.ytId ? 'Video YouTube' : s.externalUrl ? 'Link esterno' : 'Formato non supportato');
    if (/\bDTS\b/i.test(txt) && !/\b(AC3|EAC3|DDP?|DD\+|AAC|Atmos)\b/i.test(txt)) warns.push('audio DTS: il TV potrebbe restare muto');
    if (/\b(DV|DoVi|Dolby ?Vision)\b/i.test(txt) && !/HDR/i.test(txt)) warns.push('solo Dolby Vision: colori sbagliati');
    if (/\bav1\b/i.test(txt)) warns.push('AV1 non è supportato da questo TV');
    if (s.behaviorHints && s.behaviorHints.proxyHeaders) warns.push('richiede header speciali');
    if (warns.length) right.appendChild(h('div', 's-warn', '⚠  ' + warns.join('  ·  ')));
    it.appendChild(left); it.appendChild(right);
    function play() {
      Store.set('lastStream.' + p.meta.id, { addon: addon.manifest.id, name: s.name || '' });
      Screens.push('player', {
        url: StreamServer.playUrl(s), title: p.meta.name,
        subtitle: p.video ? epLabel(p.video) + '  ' + (p.video.title || p.video.name || '') : (p.meta.releaseInfo || ''),
        meta: p.meta, video: p.video, type: p.type, videoId: p.videoId, startAt: p.startAt || 0,
        nextVideo: p.video ? nextEpisode(p.meta, p.video) : null,
        stream: { addon: addon.manifest.id, name: s.name || '', binge: (s.behaviorHints && s.behaviorHints.bingeGroup) || null }
      });
    }
    /* torrent: prima faccio partire il download sul server, poi apro il player */
    function warmThenPlay() {
      if (self.warming) return;
      var token = self.token, w = StreamServer.warm(s, function (st) {
        toast('Collego il torrent…  ' + st.peers + ' peer' + (st.speed ? '  ·  ' + fmtSpeed(st.speed) : ''), 95000);
      }, 0, p.video);
      self.warming = w;
      toast('Collego il torrent…', 95000);
      w.then(function () {
        if (self.warming !== w || self.token !== token) return;
        self.warming = null;
        toast('Avvio…', 1500);
        play();
      }, function (e) {
        if (self.warming !== w) return;
        self.warming = null;
        Log.error('torrent', e.message);
        if (e.message !== 'annullato') toast('Il torrent non parte: ' + e.message, 6000);
      });
    }
    if (playable) it._onEnter = torrent ? warmThenPlay : play;
    return it;
  }
});
