#!/usr/bin/env node
// Test della guida a griglia (src/js/core/epggrid.js): caselle, orario tenuto tra i canali, prima serata.
process.env.TZ = 'Europe/Rome';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ctx = vm.createContext({ Date, Math });
vm.runInContext(fs.readFileSync('src/js/core/epggrid.js', 'utf8'), ctx, { filename: 'epggrid.js' });
const G = ctx.EpgGrid;
const T = (hm, day = 15) => { const [h, m] = hm.split(':'); return new Date(2027, 0, day, +h, +m).getTime(); };
const hm = (t) => new Date(t).toTimeString().slice(0, 5);
const p = (s, e, t) => ({ s: T(s), e: T(e), t });
const show = (cells) => [...cells].map((c) => `${hm(c.s)}-${hm(c.e)} ${c.p ? c.p.t : '·'}`);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
/* nessun buco, nessuna sovrapposizione, tutta la finestra coperta */
const whole = (cells, from, to) => {
  let at = from;
  for (const c of cells) { assert.equal(c.s, at); assert.ok(c.e > c.s); at = c.e; }
  assert.equal(at, to);
};

test('caselle: buchi riempiti, bordi tagliati, tutta la finestra coperta', () => {
  const c = G.cells([p('17:00', '18:30', 'A'), p('18:30', '19:00', 'B'), p('20:00', '23:00', 'C')], T('18:00'), T('22:00'));
  assert.deepEqual(show(c), ['18:00-18:30 A', '18:30-19:00 B', '19:00-20:00 ·', '20:00-22:00 C']);
  whole(c, T('18:00'), T('22:00'));
});
test('programmi sovrapposti, doppi o fuori dalla finestra', () => {
  const c = G.cells([p('10:00', '11:00', 'X'), p('18:00', '19:00', 'A'), p('18:00', '19:00', 'A2'), p('18:30', '20:00', 'B'), p('23:00', '23:30', 'Y')], T('18:00'), T('20:00'));
  assert.deepEqual(show(c), ['18:00-19:00 A', '19:00-20:00 B']);
});
test('canale senza guida: caselle vuote, ci si può spostare lo stesso', () => {
  const c = G.cells(undefined, T('18:00'), T('23:00'));
  assert.deepEqual(show(c), ['18:00-20:00 ·', '20:00-22:00 ·', '22:00-23:00 ·']);
  whole(c, T('18:00'), T('23:00'));
});
test('cambiando canale resta l\'orario', () => {
  const a = G.cells([p('18:00', '20:00', 'A'), p('20:00', '21:00', 'A2')], T('18:00'), T('21:00'));
  const b = G.cells([p('18:00', '18:30', 'B'), p('18:30', '19:30', 'B2'), p('19:30', '21:00', 'B3')], T('18:00'), T('21:00'));
  const now = T('19:40');
  assert.equal(b[G.indexAt(b, G.anchor(a[0], now))].p.t, 'B3');   // in onda → in onda
  assert.equal(b[G.indexAt(b, G.anchor(a[1], now))].p.t, 'B3');   // chi va in onda alle 20:00
  assert.equal(a[G.indexAt(a, G.anchor(b[1], now))].p.t, 'A');
  assert.equal(G.indexAt(a, T('10:00')), 0);
  assert.equal(G.indexAt(a, T('23:00')), 1);
});
test('la griglia scorre solo quando il programma non si legge', () => {
  const span = 150 * 60000, r = { from: T('16:00'), to: T('23:59') }, v = (s, e) => hm(G.view(T('18:00'), span, { s: T(s), e: T(e) }, r));
  assert.equal(v('17:10', '19:00'), '18:00');   // iniziato prima, ma si vede bene
  assert.equal(v('19:00', '20:00'), '18:00');
  assert.equal(v('20:15', '22:00'), '20:00');   // spunta appena
  assert.equal(v('17:00', '18:05'), '17:00');
  assert.equal(v('20:20', '20:25'), '18:00');   // corto ma tutto visibile
  assert.equal(v('23:00', '23:59'), hm(T('23:59') - span));   // non oltre la fine
});
test('prima serata: oggi, o domani dalle 23', () => {
  assert.equal(G.prime(T('10:00')), T('21:30'));
  assert.equal(G.prime(T('22:10')), T('21:30'));
  assert.equal(G.prime(T('23:05')), T('21:30', 16));
});
test('finestra: arriva dove arriva la guida, tra 6 e 30 ore', () => {
  const r = (h) => { const x = G.range(T('18:10'), h); return [hm(x.from), Math.round((x.to - T('18:00')) / 3600000)]; };
  assert.deepEqual(r(0), ['16:00', 7]);
  assert.deepEqual(r(T('12:00', 16)), ['16:00', 19]);
  assert.deepEqual(r(T('12:00', 20)), ['16:00', 31]);
});
test('giorni e durate a parole', () => {
  assert.equal(G.day(T('00:10', 16), T('23:50')), 'Domani');
  assert.equal(G.day(T('23:50'), T('00:10')), 'Oggi');
  assert.equal(G.day(T('12:00', 17), T('12:00')), 'Domenica');
  assert.deepEqual([5, 60, 95].map((m) => G.length(m * 60000)), ['5 min', '1 h', '1 h 35 min']);
});
console.log(`✔ guida a griglia: ${n} test superati`);
