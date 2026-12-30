/* Salotto — "Chi c'è sul divano?" e la scheda di una persona (nome e personaggio). */
'use strict';

Screens.register('sofa', {
  show: function () { this.sel = People.seats()[0].id; this.draw(); },
  resume: function () { this.draw(); },
  onKey: function (e) {
    if (e.keyCode !== KEY.GREEN) return false;
    Screens.back();   // il VERDE apre e chiude
    return true;
  },
  /* this.sel: la persona a fuoco, quella che si modifica */
  draw: function () {
    var self = this, box = $('dv-people'), people = People.list().length, list = People.list().concat(People.GUEST), n = list.length, step = Math.min(300, 1160 / n), w = Math.min(220, step), focus = null;
    box.innerHTML = '';
    if (!People.get(this.sel)) this.sel = People.seats()[0].id;
    list.forEach(function (p, i) {
      var el = h('div', 'dv-p focusable'), fig = h('div', 'dv-fig');
      el.style.width = w + 'px';
      el.style.left = (700 + (i - (n - 1) / 2) * step - w / 2) + 'px';
      fig.appendChild(SofaArt.person(p));
      el.appendChild(fig);
      el.appendChild(h('div', 'dv-name', People.nameOf(p)));
      el._id = p.id;
      el._onFocus = function () {
        self.sel = p.id;
        $('dv-edit').style.display = p === People.GUEST ? 'none' : '';
        $('dv-edit-l').textContent = 'Modifica ' + (p.name || 'nome e personaggio');
      };
      el._onEnter = function () {
        if (!People.toggle(p.id)) { toast('Sul divano deve restare qualcuno'); return; }
        self.paint();
      };
      box.appendChild(el);
      if (p.id === self.sel) focus = el;
    });
    if (people < People.MAX) {
      var add = h('div', 'dv-p focusable');
      add.style.left = '1420px';
      add.appendChild(h('div', 'dv-plus', '+'));
      add.appendChild(h('div', 'dv-name', 'Aggiungi'));
      add._onEnter = function () { Screens.push('person', {}); };
      box.appendChild(add);
    }
    this.paint();
    Nav.focus(focus);
  },
  paint: function () {
    var els = $('dv-people').children, names = People.seats().map(People.nameOf);
    for (var i = 0; i < els.length; i++) els[i].classList.toggle('on', People.seated(els[i]._id));
    Mood.paint($('dv-mood'));
    $('dv-sub').textContent = People.guest ? 'Finché c\'è l\'ospite, quello che guardate non resta nella cronologia.' : People.list().length === 1 ? 'Aggiungi chi guarda la TV con te: ognuno avrà i suoi episodi visti.'
      : names.length === 1 ? (names[0] === 'Tu' ? 'Guardi solo tu.' : 'Guarda solo ' + names[0] + '.')
        : 'Guardano insieme ' + names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1] + ', con il loro "Continua a guardare".';
  }
});
$('dv-edit')._onEnter = function () { Screens.push('person', { id: Screens.map.sofa.sel }); };

/* params: { id } per modificare una persona, niente per aggiungerne una: allora il personaggio proposto è a caso */
Screens.register('person', {
  show: function (params) {
    var self = this, p = params.id && People.get(params.id), body = $('pe-body'), line = h('div', 'pe-row'), rows = this.rows = [];
    this.color = p ? p.color : People.freeColor();
    this.look = p ? Look.fix(p.look) : Look.random();
    $('pe-title').textContent = p ? 'Modifica ' + People.nameOf(p) : 'Una persona in più';
    body.innerHTML = '';
    line.appendChild(h('div', 'pe-l', 'Nome'));
    var input = this.input = h('input', 'input focusable');
    input.type = 'text'; input.maxLength = 14; input.placeholder = 'OK per scrivere'; input.value = p ? p.name : '';
    input.oninput = function () { self.paint(); };
    input._onSubmit = function () { Nav.focus(rows[0]); };
    line.appendChild(input);
    body.appendChild(line);
    this.addRow('Colore', People.COLORS.map(function (c) { return { v: c, color: c }; }), function () { return self.color; }, function (v) { self.color = v; });
    [['skin', 'Pelle'], ['hair', 'Capelli'], ['beard', 'Barba o baffi'], ['hairColor', 'Colore capelli'], ['glasses', 'Occhiali'], ['extra', 'Accessorio']].forEach(function (r) {
      self.addRow(r[1], Look[r[0]], function () { return self.look[r[0]]; }, function (v) { self.look[r[0]] = v; })._part = r[0];
    });
    var actions = h('div', 'pe-actions');
    actions.appendChild(makeButton('Sorprendimi', function () { self.look = Look.random(); self.paint(); }));
    actions.appendChild(makeButton(p ? 'Salva' : 'Aggiungi', function () { self.save(p); }, 'primary'));   // scendendo si arriva qui
    body.appendChild(actions);
    if (p && People.list().length > 1) body.appendChild(SetKit.danger({
      title: 'Togli ' + People.nameOf(p), sub: 'Si cancellano i suoi episodi visti e i "Continua a guardare" dei suoi gruppi',
      onEnter: function () { People.remove(p.id); Screens.back(); toast('Persona tolta'); }
    }));
    this.paint();
    Nav.focus(p && p.name ? rows[0] : input);
  },
  /* una voce da cambiare con ◀▶ (OK = la prossima): pallini se le scelte sono colori, altrimenti il nome */
  addRow: function (label, options, get, set) {
    var self = this, row = h('div', 'pe-row focusable'), val = h('div', 'pe-v');
    var dots = options[0].color && options.map(function (o) {
      var dot = h('i', 'pe-dot');
      dot.style.background = o.color;
      val.appendChild(dot);
      return dot;
    });
    row.appendChild(h('div', 'pe-l', label));
    row.appendChild(h('div', 'pe-arrow', '◀'));
    row.appendChild(val);
    row.appendChild(h('div', 'pe-arrow', '▶'));
    function index() { return options.map(function (o) { return o.v; }).indexOf(get()); }
    row._paint = function () {
      if (dots) dots.forEach(function (d, i) { d.classList.toggle('on', i === index()); });
      else val.textContent = options[index()].label;
    };
    row._step = function (d) { set(Look.step(options, index(), d).v); self.paint(); };
    row._onEnter = function () { row._step(1); };
    this.rows.push(row);
    $('pe-body').appendChild(row);
    return row;
  },
  onKey: function (e) {
    var row = Nav.current, d = e.keyCode === KEY.LEFT ? -1 : e.keyCode === KEY.RIGHT ? 1 : 0;
    if (!d || !row || !row._step) return false;
    row._step(d);
    return true;
  },
  paint: function () {
    var fig = $('pe-fig'), bald = this.look.hair === 'none' && this.look.beard === 'none';
    fig.innerHTML = '';
    fig.appendChild(SofaArt.person({ name: this.input.value.trim() || '?', color: this.color, look: this.look }));
    this.rows.forEach(function (r) {
      r._paint();
      if (r._part === 'hairColor') r.style.display = bald ? 'none' : '';   // non colorerebbe nulla
    });
  },
  save: function (p) {
    var name = this.input.value.trim();
    if (!name) { toast('Scrivi un nome'); Nav.focus(this.input); return; }
    if (p) People.update(p.id, name, this.color, this.look);
    else {
      var added = People.add(name, this.color, this.look);
      if (added) Screens.map.sofa.sel = added.id;
    }
    Screens.back();
  }
});
