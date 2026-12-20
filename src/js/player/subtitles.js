/* Salotto — parser sottotitoli esterni SRT/VTT. */
'use strict';

/* ---------- Sottotitoli esterni (SRT / VTT) ---------- */
function parseSubs(text) {
  function ms(t) {
    var m = t.match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
    if (!m) return NaN;
    var frac = (m[4] + '00').slice(0, 3);
    return ((+(m[1] || 0) * 3600) + (+m[2] * 60) + (+m[3])) * 1000 + (+frac);
  }
  text = String(text).replace(/^\uFEFF/, '').replace(/\r/g, '');
  var cues = [];
  text.split(/\n\s*\n/).forEach(function (block) {
    var lines = block.split('\n'), i = -1;
    for (var j = 0; j < lines.length; j++) if (lines[j].indexOf('-->') >= 0) { i = j; break; }
    if (i < 0) return;
    var parts = lines[i].split('-->');
    var s = ms(parts[0]), e = ms(parts[1]);
    if (isNaN(s) || isNaN(e)) return;
    var body = lines.slice(i + 1).join('\n')
      .replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').trim();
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
