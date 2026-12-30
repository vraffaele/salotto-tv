/* Salotto — "Chi c'è sul divano?" e la scheda di una persona (nome e colore). */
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
      fig.appendChild(SofaArt.person(People.nameOf(p), p.color));
      el.appendChild(fig);
      el.appendChild(h('div', 'dv-name', People.nameOf(p)));
      el._id = p.id;
      el._onFocus = function () {
        self.sel = p.id;
        $('dv-edit').style.display = p === People.GUEST ? 'none' : '';
        $('dv-edit-l').textContent = 'Modifica ' + (p.name || 'nome e colore');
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

/* params: { id } per modificare una persona, niente per aggiungerne una */
Screens.register('person', {
  show: function (params) {
    var self = this, p = params.id && People.get(params.id), body = $('pe-body'), colors = h('div', 'pe-colors');
    this.color = p ? p.color : People.freeColor();
    $('pe-title').textContent = p ? 'Modifica ' + People.nameOf(p) : 'Una persona in più';
    body.innerHTML = '';
    body.appendChild(h('div', 'set-label', 'Nome'));
    var input = this.input = h('input', 'input focusable');
    input.type = 'text'; input.maxLength = 14; input.placeholder = 'OK per scrivere'; input.value = p ? p.name : '';
    input.oninput = function () { self.paint(); };
    input._onSubmit = function () { Nav.focus(colors.querySelector('.selected')); };
    body.appendChild(input);
    body.appendChild(h('div', 'set-label', 'Colore'));
    People.COLORS.forEach(function (c) {
      var el = h('div', 'pe-color focusable');
      el.style.background = c;
      el._color = c;
      el._onEnter = function () { self.color = c; self.paint(); };
      colors.appendChild(el);
    });
    this.colors = colors;
    body.appendChild(colors);
    body.appendChild(makeButton(p ? 'Salva' : 'Aggiungi', function () { self.save(p); }, 'primary'));
    if (p && People.list().length > 1) body.appendChild(SetKit.danger({
      title: 'Togli ' + People.nameOf(p), sub: 'Si cancellano i suoi episodi visti e i "Continua a guardare" dei suoi gruppi',
      onEnter: function () { People.remove(p.id); Screens.back(); toast('Persona tolta'); }
    }));
    this.paint();
    Nav.focus(input);
  },
  paint: function () {
    var fig = $('pe-fig'), els = this.colors.children;
    fig.innerHTML = '';
    fig.appendChild(SofaArt.person(this.input.value.trim() || '?', this.color));
    for (var i = 0; i < els.length; i++) els[i].classList.toggle('selected', els[i]._color === this.color);
  },
  save: function (p) {
    var name = this.input.value.trim();
    if (!name) { toast('Scrivi un nome'); Nav.focus(this.input); return; }
    if (p) People.update(p.id, name, this.color);
    else {
      var added = People.add(name, this.color);
      if (added) Screens.map.sofa.sel = added.id;
    }
    Screens.back();
  }
});
