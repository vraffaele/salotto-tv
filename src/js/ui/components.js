/* Salotto — componenti riutilizzabili: righe, card, bottoni. */
'use strict';

/* ---------- Componenti ---------- */
function makeRow(title, skeleton) {
  var row = h('div', 'row');
  row.appendChild(h('div', 'row-title', title));
  var items = h('div', 'row-items');
  items.setAttribute('data-scroll', 'snapx');
  var inner = h('div', 'row-inner');
  items.appendChild(inner);
  row.appendChild(items);
  row._inner = inner;
  if (skeleton) for (var i = 0; i < 9; i++) inner.appendChild(h('div', 'card skeleton'));
  return row;
}
function clearSkeleton(row) {
  var sk = row._inner.querySelectorAll('.skeleton');
  for (var i = 0; i < sk.length; i++) removeEl(sk[i]);
}

/* barra di avanzamento; frac 0..1. cls: 'card-progress' | 'btn-progress' */
function progressBar(cls, frac) {
  var bar = h('div', cls), fill = h('div', cls + '-fill');
  fill.style.width = Math.round(Math.min(1, frac) * 100) + '%';
  bar.appendChild(fill);
  return bar;
}

function makeCard(o, onEnter) {
  // o: { name, poster, badge, progress (0..1), dots: colori di chi segue la serie per conto suo }
  var c = h('div', 'card focusable');
  var box = h('div', 'card-img');
  box.appendChild(h('div', 'card-fallback', o.name || ''));
  if (o.poster) box.appendChild(Lazy.img(o.poster));
  if (o.badge) box.appendChild(h('div', 'card-badge', o.badge));
  if (o.dots) {
    var dots = h('div', 'card-dots');
    o.dots.forEach(function (c) { dots.appendChild(h('i')).style.background = c; });
    box.appendChild(dots);
  }
  if (o.progress) box.appendChild(progressBar('card-progress', o.progress));
  c.appendChild(box);
  c._onEnter = onEnter;
  return c;
}

function makeButton(label, onEnter, cls, icon) {
  var b = h('div', 'btn focusable' + (cls ? ' ' + cls : ''));
  if (icon) b.appendChild(h('span', 'ico ico-' + icon));
  b.appendChild(h('span', 'btn-label', label));
  b._onEnter = onEnter;
  return b;
}

function pill(text, cls) { return h('span', 'pill' + (cls ? ' ' + cls : ''), text); }
