/* Salotto — caratteristiche delle sorgenti (qualità, HDR, codec, audio…), filtri e ordinamento. */
'use strict';

/* Legge dal testo della sorgente (nome, titolo, nome del file) quello che serve per etichette e filtri. */
function streamInfo(txt) {
  var o = {};
  o.res = /2160p|\b4k\b|\buhd\b/i.test(txt) ? '4K' : /1080p/i.test(txt) ? '1080p' : /720p/i.test(txt) ? '720p' : /480p|\bsd\b/i.test(txt) ? 'SD' : null;
  o.hdr10p = /hdr10\+|hdr10plus/i.test(txt);
  o.hdr = o.hdr10p || /\bhdr/i.test(txt);
  o.dv = /\b(dv|dovi|dolby ?vision)\b/i.test(txt);
  o.codec = /hevc|x265|h\.?265/i.test(txt) ? 'hevc' : /x264|h\.?264|\bavc\b/i.test(txt) ? 'h264' : /\bav1\b/i.test(txt) ? 'av1' : null;
  o.av1 = /\bav1\b/i.test(txt);
  o.audio = /atmos/i.test(txt) ? 'atmos' : /\bddp|dd\+|e-?ac-?3/i.test(txt) ? 'ddp' : /\bac-?3\b|\bdd\b|5\.1/i.test(txt) ? '51' : null;
  /* DTS senza una traccia alternativa che il TV sa decodificare */
  o.dtsOnly = /\bDTS\b/i.test(txt) && !/\b(AC3|EAC3|DDP?|DD\+|AAC|Atmos)\b/i.test(txt);
  /* audio che il TV non decodifica (DTS, TrueHD, anche "TrueHD Atmos") senza AC3/E-AC3/AAC in alternativa */
  o.badAudio = /\bDTS\b|true-?hd/i.test(txt) && !/\b(AC-?3|E-?AC-?3|DDP?(5\.1|7\.1)?|DD\+|AAC)\b/i.test(txt);
  o.remux = /\bremux\b|\bbdremux\b/i.test(txt);
  var sz = txt.match(/(\d+(?:[.,]\d+)?)\s?(GB|MB)\b/i);
  o.sizeText = sz ? sz[1].replace(',', '.') + ' ' + sz[2].toUpperCase() : null;
  o.size = sz ? parseFloat(sz[1].replace(',', '.')) * (/gb/i.test(sz[2]) ? 1024 : 1) : 0;   // in MB
  o.ita = /\bita\b|italian|🇮🇹/i.test(txt);
  return o;
}

/* Etichette colorate mostrate su ogni sorgente: [testo, classe] */
function streamTags(txt) {
  var i = streamInfo(txt), t = [];
  if (i.res) t.push([i.res, 'q' + (i.res === '4K' ? ' q4k' : '')]);
  if (i.hdr10p) t.push(['HDR10+', 'hdr']);
  else if (i.hdr) t.push(['HDR', 'hdr']);
  if (i.dv) t.push(['Dolby Vision', 'dv']);
  if (i.codec === 'hevc') t.push(['HEVC', 'cod']);
  else if (i.codec === 'h264') t.push(['H.264', 'cod']);
  if (i.av1) t.push(['AV1', 'warn']);
  if (i.audio === 'atmos') t.push(['Atmos', 'aud']);
  else if (i.audio === 'ddp') t.push(['DD+', 'aud']);
  else if (i.audio === '51') t.push(['5.1', 'aud']);
  if (i.sizeText) t.push([i.sizeText, 'size']);
  if (i.ita) t.push(['ITA', 'lang']);
  return t;
}

/* Gruppi di filtri. Ogni opzione ha un test su "f", le caratteristiche di una sorgente:
 * streamInfo(...) più addon (id), addonName e kind ('http' | 'torrent' | 'altro').
 * La prima opzione di ogni gruppo è "tutte" e non filtra. */
/* Sorgenti che questo TV (Samsung 2018) riproduce: niente AV1, niente audio solo DTS/TrueHD,
 * niente "solo Dolby Vision" (colori sbagliati). Il 4K HEVC con HDR10/HDR10+ resta. */
function streamCompatible(f) { return !f.av1 && !f.badAudio && !(f.dv && !f.hdr); }

var STREAM_FILTERS = [
  { id: 'compat', label: 'Per questo TV', options: [
    { id: 'tv', label: 'Solo compatibili', test: streamCompatible },
    /* i remux e i file oltre 30 GB partono solo con tanti peer e una rete veloce */
    { id: 'fast', label: 'Compatibili e leggeri (no remux, max 30 GB)', test: function (f) {
      return streamCompatible(f) && !f.remux && !(f.size > 30 * 1024);
    } }
  ] },
  { id: 'addon', label: 'Fonte', options: [] },   // riempito con gli addon che rispondono
  { id: 'q', label: 'Qualità', options: [
    { id: '4K', label: '4K', test: function (f) { return f.res === '4K'; } },
    { id: '1080p', label: '1080p', test: function (f) { return f.res === '1080p'; } },
    { id: '720p', label: '720p', test: function (f) { return f.res === '720p'; } },
    { id: 'SD', label: 'SD', test: function (f) { return f.res === 'SD'; } },
    { id: 'nd', label: 'Non indicata', test: function (f) { return !f.res; } }
  ] },
  { id: 'hdr', label: 'Colore', options: [
    { id: 'hdr', label: 'HDR', test: function (f) { return f.hdr; } },
    { id: 'sdr', label: 'SDR', test: function (f) { return !f.hdr && !f.dv; } },
    { id: 'nodv', label: 'Senza solo Dolby Vision', test: function (f) { return !(f.dv && !f.hdr); } }
  ] },
  { id: 'codec', label: 'Codec', options: [
    { id: 'hevc', label: 'HEVC (H.265)', test: function (f) { return f.codec === 'hevc'; } },
    { id: 'h264', label: 'H.264', test: function (f) { return f.codec === 'h264'; } },
    { id: 'noav1', label: 'Senza AV1', test: function (f) { return !f.av1; } }
  ] },
  { id: 'audio', label: 'Audio', options: [
    { id: 'atmos', label: 'Dolby Atmos', test: function (f) { return f.audio === 'atmos'; } },
    { id: 'dolby', label: 'Dolby (Atmos, DD+, 5.1)', test: function (f) { return !!f.audio; } },
    { id: 'nodts', label: 'Senza DTS', test: function (f) { return !f.dtsOnly; } }
  ] },
  { id: 'lang', label: 'Lingua', options: [
    { id: 'ita', label: 'Italiano', test: function (f) { return f.ita; } },
    { id: 'other', label: 'Altre lingue', test: function (f) { return !f.ita; } }
  ] },
  { id: 'kind', label: 'Tipo', options: [
    { id: 'http', label: 'Diretto (HTTP)', test: function (f) { return f.kind === 'http'; } },
    { id: 'torrent', label: 'Torrent', test: function (f) { return f.kind === 'torrent'; } }
  ] }
];

var STREAM_SORTS = [
  { id: 'addon', label: 'Come arrivano' },
  { id: 'auto', label: 'Consigliate prima' },
  { id: 'quality', label: 'Qualità migliore' },
  { id: 'big', label: 'Più grandi prima' },
  { id: 'small', label: 'Più leggere prima' }
];

var StreamFilter = {
  KEY: 'streamFilters',

  /* scelte salvate: { addon: 'id', q: '1080p', …, sort: 'quality' } */
  load: function () {
    var v = Store.get(this.KEY, null);
    v = v && typeof v === 'object' ? v : {};
    if (!('compat' in v)) v.compat = 'tv';   // di base si vedono solo le sorgenti compatibili ('all' = tutte)
    return v;
  },
  save: function (sel) { Store.set(this.KEY, sel); },

  group: function (gid) {
    for (var i = 0; i < STREAM_FILTERS.length; i++) if (STREAM_FILTERS[i].id === gid) return STREAM_FILTERS[i];
    return null;
  },
  option: function (gid, oid) {
    var g = this.group(gid);
    if (!g) return null;
    for (var i = 0; i < g.options.length; i++) if (g.options[i].id === oid) return g.options[i];
    return null;
  },
  /* aggiunge la fonte "addon" se non c'è ancora */
  addAddon: function (id, name) {
    var g = this.group('addon');
    if (this.option('addon', id)) return;
    g.options.push({ id: id, label: name || id, test: function (f) { return f.addon === id; } });
  },
  resetAddons: function () { this.group('addon').options = []; },

  /* la sorgente passa tutti i filtri attivi (escluso, se indicato, il gruppo "skip") */
  matches: function (f, sel, skip) {
    for (var i = 0; i < STREAM_FILTERS.length; i++) {
      var g = STREAM_FILTERS[i];
      if (g.id === skip || !sel[g.id]) continue;
      var o = this.option(g.id, sel[g.id]);
      if (o && !o.test(f)) return false;
    }
    return true;
  },
  /* quante sorgenti resterebbero scegliendo ogni opzione (con gli altri filtri attivi) */
  counts: function (list, sel) {
    var out = {}, self = this;
    STREAM_FILTERS.forEach(function (g) {
      var c = { _all: 0 };
      g.options.forEach(function (o) { c[o.id] = 0; });
      list.forEach(function (f) {
        if (!self.matches(f, sel, g.id)) return;
        c._all++;
        g.options.forEach(function (o) { if (o.test(f)) c[o.id]++; });
      });
      out[g.id] = c;
    });
    return out;
  },
  activeCount: function (sel) {
    var n = 0, self = this;
    STREAM_FILTERS.forEach(function (g) { if (sel[g.id] && self.option(g.id, sel[g.id])) n++; });
    return n;
  },

  /* punteggio per "qualità migliore": risoluzione, poi HDR, poi audio, poi dimensione */
  score: function (f) {
    var r = { '4K': 4, '1080p': 3, '720p': 2, 'SD': 1 }[f.res] || 0;
    return r * 1000 + (f.hdr ? 300 : 0) + (f.audio ? 100 : 0) - (f.badAudio ? 50 : 0) - (f.av1 ? 500 : 0) + Math.min(99, f.size / 1024);
  },
  /* confronto per Array.sort; a parità resta l'ordine di arrivo (f.n) */
  compare: function (sort) {
    var self = this;
    return function (a, b) {
      var d = 0;
      if (sort === 'auto') d = b.points - a.points;   // calcolati da AutoPick
      else if (sort === 'quality') d = self.score(b) - self.score(a);
      else if (sort === 'big') d = b.size - a.size;
      else if (sort === 'small') d = (a.size || Infinity) - (b.size || Infinity);
      if (d !== d) d = 0;   // NaN (Infinity - Infinity)
      return d || a.n - b.n;
    };
  }
};
