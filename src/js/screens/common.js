/* Salotto — utilità condivise tra le schermate, sfondo hero. */
'use strict';

/* ---------- utilità ---------- */
function sortedVideos(meta) {
  var v = (meta.videos || []).slice();
  v.sort(function (a, b) {
    var sa = a.season || 0, sb = b.season || 0;
    if (sa === 0 && sb !== 0) return 1;
    if (sb === 0 && sa !== 0) return -1;
    if (sa !== sb) return sa - sb;
    return (a.episode || 0) - (b.episode || 0);
  });
  return v;
}
function nextEpisode(meta, video) {
  var v = sortedVideos(meta);
  for (var i = 0; i < v.length; i++) if (v[i].id === video.id) return v[i + 1] && !isFuture(v[i + 1]) ? v[i + 1] : null;
  return null;
}
function isFuture(v) { return v.released && new Date(v.released).getTime() > Date.now(); }
function hasEpisodes(meta) { return meta.type === 'series' || (meta.videos && meta.videos.length > 1); }

/* card di un titolo di un catalogo: OK ne apre la scheda */
function titleCard(m) {
  return makeCard({ name: m.name, poster: m.poster || artFor(m).poster }, function () {
    Screens.push('detail', { type: m.type, id: m.id, preview: m });
  });
}

/* Titolo: testo subito, poi il logo grafico se esiste (senza "salti") */
function setTitle(box, name, logo, textCls) {
  var tok = {};
  box._tok = tok;
  box.innerHTML = '';
  box.appendChild(h('div', textCls, name || ''));
  if (!logo) return;
  Lazy.load(logo, function (url, img) {
    if (box._tok !== tok || img.naturalWidth < 40) return;
    img.className = 'logo-img';
    box.innerHTML = '';
    box.appendChild(img);
  });
}
function fillChips(box, m, extra) {
  box.innerHTML = '';
  if (extra) box.appendChild(pill(extra, 'accent'));
  var year = m.releaseInfo || m.year;
  if (year) box.appendChild(pill(String(year), 'plain'));
  if (m.runtime) box.appendChild(pill(m.runtime, 'plain'));
  if (m.imdbRating) box.appendChild(pill('IMDb ' + m.imdbRating, 'imdb'));
  (m.genres || m.genre || []).slice(0, 3).forEach(function (g) { box.appendChild(pill(g, 'ghost')); });
}

/* Sfondo della home con dissolvenza incrociata tra due livelli */
var Hero = {
  cur: 'a', lastBg: null, timer: null,
  show: function (o) {
    var self = this;
    clearTimeout(this.timer);
    this.timer = setTimeout(function () { self.render(o); }, 170);
  },
  render: function (o) {
    var self = this, info = $('hero-info'), art = artFor(o);
    info.classList.add('swap');
    clearTimeout(this.swapT);
    this.swapT = setTimeout(function () {
      $('h-kicker').textContent = o.kicker || typeLabel(o.type || '');
      setTitle($('h-title'), o.name, art.logo, 'h-name');
      fillChips($('h-chips'), o, o.extraChip);
      $('h-desc').textContent = o.description || '';
      info.classList.remove('swap');
    }, 140);
    if (!art.bg) {
      this.lastBg = null;
      $('hero-a').classList.remove('show'); $('hero-b').classList.remove('show');
      return;
    }
    if (art.bg === this.lastBg) return;
    this.lastBg = art.bg;
    var want = art.bg;
    Lazy.load(want, function (url) {
      if (self.lastBg !== want) return;
      var next = self.cur === 'a' ? 'b' : 'a';
      var el = $('hero-' + next);
      el.style.backgroundImage = 'url("' + url + '")';
      el.classList.add('show');
      $('hero-' + self.cur).classList.remove('show');
      self.cur = next;
    });
  }
};
