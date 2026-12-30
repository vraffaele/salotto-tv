/* Salotto — sottotitoli: parser SRT/VTT, pulizia del testo, ordine delle lingue. */
'use strict';

/* Testo da mostrare: via i codici di stile. Gli a capo scritti come codice (<br>, \N) diventano a capo veri:
 * cancellandoli, l'ultima parola di una riga resterebbe attaccata alla prima di quella dopo. */
function cleanSub(t) {
  return String(t || '')
    .replace(/\r*\n|\r|\u2028|\u2029|<br\s*\/?>|<\/(?:p|div)>|\\[Nn]/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '')
    .replace(/\\h|&nbsp;|\u00a0/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&')
    .replace(/[ \t]*\n\s*/g, '\n').trim();
}
/* Sottotitoli esterni da proporre: prima la lingua preferita, poi l'inglese, poi le altre in ordine alfabetico, uno per lingua. */
function sortSubs(list, pref) {
  var seen = {};
  function rank(s) { return langIs(s.lang, pref) ? 0 : langIs(s.lang, 'eng') ? 1 : 2; }
  return list.map(function (s, i) { return { s: s, i: i, r: rank(s), n: langName(s.lang) }; })
    .sort(function (a, b) { return a.r - b.r || (a.n < b.n ? -1 : a.n > b.n ? 1 : a.i - b.i); })
    .filter(function (x) { seen[x.n] = (seen[x.n] || 0) + 1; return seen[x.n] <= [15, 8, 1][x.r]; })
    .map(function (x) { return { url: x.s.url, lang: x.s.lang, id: x.s.id, source: x.s.source, other: x.r === 2 }; });
}

/* ---------- Sottotitoli esterni (SRT / VTT) ---------- */
function parseSubs(text) {
  function ms(t) {
    var m = t.match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
    if (!m) return NaN;
    var frac = (m[4] + '00').slice(0, 3);
    return ((+(m[1] || 0) * 3600) + (+m[2] * 60) + (+m[3])) * 1000 + (+frac);
  }
  text = String(text).replace(/^\uFEFF/, '').replace(/\r+\n/g, '\n').replace(/\r/g, '\n');
  var cues = [];
  text.split(/\n\s*\n/).forEach(function (block) {
    var lines = block.split('\n'), i = -1;
    for (var j = 0; j < lines.length; j++) if (lines[j].indexOf('-->') >= 0) { i = j; break; }
    if (i < 0) return;
    var parts = lines[i].split('-->');
    var s = ms(parts[0]), e = ms(parts[1]);
    if (isNaN(s) || isNaN(e)) return;
    var body = cleanSub(lines.slice(i + 1).join('\n'));
    if (body) cues.push({ s: s, e: e, t: body });
  });
  cues.sort(function (a, b) { return a.s - b.s; });
  return cues;
}
function findCue(cues, t) {
  var lo = 0, hi = cues.length - 1, idx = -1;
  while (lo <= hi) { var mid = (lo + hi) >> 1; if (cues[mid].s <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
  // controlla anche qualche cue precedente (possono sovrapporsi)
  for (var k = idx; k >= 0 && k > idx - 4; k--) if (t <= cues[k].e) return cues[k];
  return null;
}
