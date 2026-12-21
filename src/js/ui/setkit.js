/* Salotto — mattoni della schermata Impostazioni: righe, interruttori, scelte, campi, schede di stato. */
'use strict';

/* icone a tratto (SVG in linea: prendono il colore del testo) */
var SetIcons = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.8 2.8L16.2 9.6"/>',
  addon: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 3.5v7M13.5 7h7"/>',
  server: '<rect x="2.5" y="4" width="19" height="12.5" rx="2.5"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  services: '<rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/><path d="M10 9v6l5-3z"/>',
  tv: '<rect x="2.5" y="8" width="19" height="12.5" rx="3"/><path d="M7.5 3l4.5 5 4.5-5"/>',
  play: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.4v.2"/>'
};

var SetKit = {
  key: function (el, k) { if (k) el.setAttribute('data-k', k); return el; },

  icon: function (name) {
    var s = h('span', 'set-ico');
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + SetIcons[name] + '</svg>';
    return s;
  },

  /* riga a tutta larghezza: titolo e spiegazione a sinistra, valore a destra.
   * o: { key, title, sub, value, cls, onEnter } — row.setValue / row.setSub la aggiornano sul posto */
  row: function (o) {
    var r = this.key(h('div', 'sr focusable' + (o.cls ? ' ' + o.cls : '')), o.key);
    var txt = h('div', 'sr-text'), title = h('div', 'sr-title', o.title), sub = h('div', 'sr-sub', o.sub || '');
    txt.appendChild(title);
    txt.appendChild(sub);
    if (!o.sub) sub.style.display = 'none';
    r.appendChild(txt);
    var val = h('div', 'sr-value', o.value || '');
    r.appendChild(val);
    r.setTitle = function (t) { title.textContent = t; };
    r.setSub = function (t) { sub.textContent = t || ''; sub.style.display = t ? '' : 'none'; };
    r.setValue = function (t) { val.textContent = t || ''; };
    r._onEnter = o.onEnter;
    return r;
  },

  /* interruttore: cambia sul posto. o: { key, title, sub, on, onChange(on) } */
  toggle: function (o) {
    var on = !!o.on, r = this.row({ key: o.key, title: o.title, sub: o.sub, cls: 'sr-toggle' });
    var sw = h('div', 'switch' + (on ? ' on' : ''));
    sw.appendChild(h('i'));
    r.appendChild(sw);
    r._onEnter = function () {
      on = !on;
      sw.classList.toggle('on', on);
      o.onChange(on);
    };
    return r;
  },

  /* scelta da un menu a tendina. o: { key, title, sub, options: [{ v, label }], value, onPick(v) } */
  select: function (o) {
    function label(v) { return o.options.filter(function (x) { return x.v === v; }).map(function (x) { return x.label; })[0] || ''; }
    var cur = o.value, r = this.row({ key: o.key, title: o.title, sub: o.sub, value: label(cur), cls: 'sr-select' });
    r._onEnter = function () {
      Dropdown.open(r, {
        title: o.title, align: 'right',
        items: o.options.map(function (x) { return { label: x.label, selected: x.v === cur }; }),
        onPick: function (i) { cur = o.options[i].v; r.setValue(label(cur)); o.onPick(cur); }
      });
    };
    return r;
  },

  /* azione delicata: chiede un secondo OK prima di farla */
  danger: function (o) {
    var r = this.row({ key: o.key, title: o.title, sub: o.sub, cls: 'sr-danger' }), timer = null;
    function disarm() { clearTimeout(timer); timer = null; r.classList.remove('armed'); r.setTitle(o.title); }
    r._onEnter = function () {
      if (timer) { disarm(); o.onEnter(); return; }
      r.classList.add('armed');
      r.setTitle('Premi di nuovo OK per confermare');
      timer = setTimeout(disarm, 3000);
    };
    return r;
  },

  /* campo di testo con etichetta e, se c'è o.button, un tasto a destra che salva.
   * o: { key, label, value, placeholder, type, button, onSave(testo) } → elemento con .input */
  field: function (o) {
    var box = h('div', 'sf'), line = h('div', 'sf-line');
    box.appendChild(h('div', 'set-label', o.label));
    var input = this.key(h('input', 'input focusable'), o.key);
    input.type = o.type || 'text';
    input.placeholder = o.placeholder || '';
    input.value = o.value || '';
    function save() { o.onSave(input.value.trim(), input); }
    if (o.onSave) input._onSubmit = save;
    line.appendChild(input);
    if (o.button) line.appendChild(this.key(makeButton(o.button, save, 'sf-btn'), o.key + '-ok'));
    box.appendChild(line);
    box.input = input;
    return box;
  },

  /* scheda di stato in cima al pannello; state: ok | off | wait | none */
  status: function (state, title, sub) {
    var c = h('div', 'st'), t = h('div', 'st-title'), s = h('div', 'st-sub'), txt = h('div', 'st-text');
    c.appendChild(h('div', 'st-led'));
    txt.appendChild(t); txt.appendChild(s);
    c.appendChild(txt);
    c.set = function (st, a, b) { c.className = 'st ' + st; t.textContent = a; s.textContent = b || ''; };
    c.set(state, title, sub);
    return c;
  },

  /* istruzioni numerate per l'accesso col telefono */
  steps: function (box, title, list) {
    box.appendChild(h('div', 'qr-title', title));
    list.forEach(function (t, i) {
      var st = h('div', 'qr-step');
      st.appendChild(h('span', 'qr-num', String(i + 1)));
      st.appendChild(document.createTextNode(t));
      box.appendChild(st);
    });
  },

  note: function (t) { return h('div', 'set-note', t); }
};
