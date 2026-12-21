/* Salotto — menu a tendina sotto un elemento, usabile col telecomando. */
'use strict';

/* Dropdown.open(anchor, { title, align, items: [{ label, count, selected, sep }], onPick(i) })
 * Mentre è aperto le frecce girano solo tra le sue voci; OK sceglie, Indietro chiude.
 * La schermata deve passare i tasti a Dropdown.onKey(e) prima dei propri. */
var Dropdown = {
  el: null, anchor: null, prevScope: null, opts: null,

  isOpen: function () { return !!this.el; },

  open: function (anchor, opts) {
    this.close(true);
    var self = this, box = h('div', 'dropdown'), list = h('div', 'dd-list');
    list.setAttribute('data-scroll', 'y');
    if (opts.title) box.appendChild(h('div', 'dd-title', opts.title));
    var focus = null;
    opts.items.forEach(function (it, i) {
      if (it.sep) list.appendChild(h('div', 'dd-sep'));
      var row = h('div', 'dd-item focusable' + (it.selected ? ' selected' : '') + (it.dim ? ' dim' : ''));
      row.appendChild(h('span', 'dd-check', it.selected ? '✓' : ''));
      row.appendChild(h('span', 'dd-label', it.label));
      if (it.count !== undefined && it.count !== null) row.appendChild(h('span', 'dd-count', String(it.count)));
      row._onEnter = function () { self.close(); opts.onPick(i); };
      list.appendChild(row);
      if (it.selected && !focus) focus = row;
    });
    box.appendChild(list);
    var screen = anchor.parentElement;
    while (screen && !screen.classList.contains('screen')) screen = screen.parentElement;
    (screen || document.body).appendChild(box);
    var r = anchor.getBoundingClientRect();
    var left = opts.align === 'right' ? r.right - box.offsetWidth : r.left;
    box.style.left = Math.min(left, 1920 - box.offsetWidth - 40) + 'px';
    box.style.top = Math.min(r.bottom + 14, 1080 - box.offsetHeight - 40) + 'px';
    // forza il layout prima della classe "open", così l'animazione parte
    void box.offsetWidth;
    box.classList.add('open');
    anchor.classList.add('open');
    this.el = box; this.anchor = anchor; this.opts = opts;
    this.prevScope = Nav.scope;
    Nav.setScope(box);
    Nav.focus(focus || Nav.items()[0]);
  },

  close: function (silent) {
    if (!this.el) return;
    var box = this.el, anchor = this.anchor;
    this.el = null;
    if (box.parentNode) box.parentNode.removeChild(box);
    anchor.classList.remove('open');
    Nav.setScope(this.prevScope || document.body);
    if (!silent && anchor.offsetParent !== null) Nav.focus(anchor);
    if (!silent && this.opts && this.opts.onClose) this.opts.onClose();
  },

  /* true se il tasto è stato gestito dal menu */
  onKey: function (e) {
    if (!this.el) return false;
    var k = e.keyCode;
    if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) { this.close(); return true; }
    if (k === KEY.LEFT || k === KEY.RIGHT) return true;   // resta nel menu
    return false;
  }
};
