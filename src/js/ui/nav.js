/* Salotto — navigazione spaziale col telecomando. */
'use strict';

function setTransform(el, v) {
  if (el._tf === v) return;
  el._tf = v;
  el.style.webkitTransform = v;
  el.style.transform = v;
}

function ensureVisible(el) {
  var child = el, p = el.parentElement;
  while (p && p !== document.body) {
    var mode = p.getAttribute && p.getAttribute('data-scroll');
    if (mode === 'snapx') {
      // la locandina a fuoco resta allineata a sinistra, come su Netflix
      var inner = p.firstElementChild;
      var max = Math.max(0, inner.offsetWidth - p.clientWidth);
      if (inner._pad === undefined) inner._pad = parseInt(getComputedStyle(inner).paddingLeft, 10) || 0;
      var x = Math.max(0, Math.min(max, el.offsetLeft - inner._pad));
      if (max < 240 && el.offsetLeft + el.offsetWidth <= p.clientWidth - 30) x = 0;   // riga quasi tutta visibile: non spostarla
      setTransform(inner, 'translate3d(' + (-x) + 'px,0,0)');
    } else if (mode === 'snapy') {
      // la riga a fuoco sale in cima all'area delle righe
      var inn = p.firstElementChild;
      var row = el;
      while (row && row.parentElement !== inn) row = row.parentElement;
      if (row) {
        setTransform(inn, 'translate3d(0,' + (-row.offsetTop) + 'px,0)');
        if (p._row && p._row !== row) p._row.classList.remove('current');
        row.classList.add('current');
        p._row = row;
      }
    } else if (mode === 'y') {
      var pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
      var pad = Math.min(160, pr.height / 4);
      if (r.top < pr.top + pad) p.scrollTop -= (pr.top + pad - r.top);
      else if (r.bottom > pr.bottom - pad) p.scrollTop += (r.bottom - (pr.bottom - pad));
    }
    child = p;
    p = p.parentElement;
  }
}

var Nav = {
  current: null,
  scope: document.body,

  setScope: function (el) { this.scope = el; },
  items: function () {
    var all = this.scope.querySelectorAll('.focusable');
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.offsetParent !== null && !el.classList.contains('disabled')) out.push(el);
    }
    return out;
  },
  focus: function (el) {
    if (!el) return;
    if (this.current && this.current !== el) this.current.classList.remove('focused');
    this.current = el;
    el.classList.add('focused');
    if (el._onFocus) el._onFocus();
    ensureVisible(el);
  },
  blur: function () {
    if (this.current) this.current.classList.remove('focused');
    this.current = null;
  },
  first: function () { var it = this.items(); if (it.length) this.focus(it[0]); },
  valid: function () {
    return this.current && this.scope.contains(this.current) && this.current.offsetParent !== null;
  },
  move: function (dir) {
    if (!this.valid()) { this.first(); return; }
    var cur = this.current, cr = cur.getBoundingClientRect();
    var cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    var best = null, bestScore = Infinity, items = this.items();
    // in su/giù tra righe di locandine: preferisci quella più a sinistra visibile (stile TV)
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el === cur) continue;
      var r = el.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2, main, cross;
      if (dir === 'left') { if (r.right > cr.left + 4) continue; main = cr.left - r.right; cross = Math.abs(y - cy); }
      else if (dir === 'right') { if (r.left < cr.right - 4) continue; main = r.left - cr.right; cross = Math.abs(y - cy); }
      else if (dir === 'up') { if (r.bottom > cr.top + 4) continue; main = cr.top - r.bottom; cross = Math.abs(x - cx); }
      else { if (r.top < cr.bottom - 4) continue; main = r.top - cr.bottom; cross = Math.abs(x - cx); }
      if ((dir === 'up' || dir === 'down') && (r.right < 0 || r.left > 1920)) cross += 5000; // fuori schermo
      var score = (dir === 'left' || dir === 'right') ? main + cross * 4 : main * 2 + cross;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    // tornando su una riga, riprendi la locandina dove l'avevi lasciata
    if (best && (dir === 'up' || dir === 'down') && best.parentElement !== cur.parentElement) {
      var rowInner = best.parentElement;
      if (rowInner && rowInner._last && rowInner._last.parentElement === rowInner && rowInner._last.offsetParent !== null) best = rowInner._last;
    }
    if (best) {
      if (cur.parentElement) cur.parentElement._last = cur;
      this.focus(best);
    }
    return !!best;
  }
};
