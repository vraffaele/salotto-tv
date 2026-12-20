/* Salotto — log a schermo e gestione errori globali. */
'use strict';

/* ---------- Log a schermo (utile perché sui TV 2018 il debug remoto non va) ---------- */
var Log = (function () {
  var lines = [];
  function add(level, args) {
    var msg = Array.prototype.map.call(args, function (a) {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return a.message;
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(' ');
    lines.push('[' + new Date().toTimeString().slice(0, 8) + '] ' + level + ' ' + msg);
    if (lines.length > 300) lines.shift();
    var el = $('log');
    if (el && el.classList.contains('show')) { el.textContent = lines.join('\n'); el.scrollTop = el.scrollHeight; }
  }
  return {
    info: function () { add('·', arguments); if (window.console) console.log.apply(console, arguments); },
    error: function () { add('✖', arguments); if (window.console) console.error.apply(console, arguments); },
    text: function () { return lines.join('\n'); }
  };
})();
window.onerror = function (msg, src, line) { Log.error(msg + ' @ ' + (src || '').split('/').pop() + ':' + line); };
window.addEventListener('unhandledrejection', function (e) { Log.error('Promise:', e.reason); });

function toggleLog() {
  var el = $('log');
  el.classList.toggle('show');
  if (el.classList.contains('show')) { el.textContent = Log.text(); el.scrollTop = el.scrollHeight; }
}
