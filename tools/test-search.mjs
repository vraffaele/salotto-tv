#!/usr/bin/env node
// Test della ricerca: cronologia (src/js/core/searchhistory.js) e scelta dei cataloghi (src/js/core/addons.js).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
const ctx = vm.createContext({
  Store: {
    get: (k, d) => (k in store ? JSON.parse(store[k]) : d),
    set: (k, v) => { store[k] = JSON.stringify(v); },
    del: (k) => { delete store[k]; }
  },
  Log: { info() {}, error() {} }, fetchJSON() {}, typeLabel: (t) => t
});
for (const f of ['searchhistory', 'addons']) vm.runInContext(fs.readFileSync(`src/js/core/${f}.js`, 'utf8'), ctx, { filename: f });
const { SearchHistory: H, Addons } = ctx;
const list = () => [...H.list()];
let n = 0;
const test = (name, fn) => { delete store.searches; fn(); n++; console.log('  ✔ ' + name); };

test('le ultime 8 ricerche, dalla più recente', () => {
  assert.deepEqual(list(), []);
  for (let i = 1; i <= 10; i++) H.add('film ' + i);
  assert.deepEqual(list(), [10, 9, 8, 7, 6, 5, 4, 3].map((i) => 'film ' + i));
});
test('niente doppioni: maiuscole e spazi non contano, la ripetuta torna in cima', () => {
  H.add('spider man'); H.add('dune'); H.add('  Spider   MAN ');
  assert.deepEqual(list(), ['Spider MAN', 'dune']);
  H.add('spiderman');
  assert.deepEqual(list(), ['spiderman', 'dune']);
});
test('le ricerche vuote non si salvano', () => { H.add('   '); assert.deepEqual(list(), []); });
test('si toglie una voce sola, o tutte', () => {
  H.add('a1'); H.add('b2'); H.add('c3');
  H.remove('B2');
  assert.deepEqual(list(), ['c3', 'a1']);
  H.clear();
  assert.deepEqual(list(), []);
});
test('dati rovinati nello Store non bloccano la schermata', () => {
  store.searches = '{"x":1}'; assert.deepEqual(list(), []);
  store.searches = '["dune",null,3,""]'; assert.deepEqual(list(), ['dune']);
});

const cinemeta = { transportUrl: 'https://c/manifest.json', manifest: ctx.CINEMETA_FALLBACK };
const addon = (id, catalogs) => ({ transportUrl: `https://${id}/manifest.json`, manifest: { id, name: id, catalogs } });
const search = [{ name: 'search', isRequired: true }];
const chosen = (...l) => { Addons.list = l; return [...Addons.searchCatalogs()].map((c) => `${c.addon.manifest.name}:${c.type}:${c.id}`); };
const CM = ['Cinemeta:movie:top', 'Cinemeta:series:top'];

test('solo Cinemeta: film e serie', () => assert.deepEqual(chosen(cinemeta), CM));
test('Cinemeta c\'è sempre, dopo gli altri addon', () => {
  const a = addon('alfa', [{ type: 'movie', id: 's', extra: search }]);
  const b = addon('beta', [{ type: 'series', id: 's', extraSupported: ['search'] }]);
  assert.deepEqual(chosen(cinemeta, a, b), ['alfa:movie:s', 'beta:series:s', ...CM]);
});
test('fuori i cataloghi senza ricerca o che chiedono altro', () => {
  const a = addon('alfa', [
    { type: 'movie', id: 'no', extra: [{ name: 'skip' }] },
    { type: 'movie', id: 'genere', extra: [...search, { name: 'genre', isRequired: true }] }
  ]);
  assert.deepEqual(chosen(a, cinemeta), CM);
});
console.log(`✔ ricerca: ${n} test superati`);
