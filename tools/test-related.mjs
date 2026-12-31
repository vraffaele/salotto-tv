#!/usr/bin/env node
// Test di saghe e titoli simili (src/js/core/related.js), con un TMDB finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
let calls, answers;
const ctx = vm.createContext({
  Log: { info() {}, error() {} },
  Store: {
    get: (k, d) => (k in store ? JSON.parse(store[k]) : d),
    set: (k, v) => { store[k] = JSON.stringify(v); },
    del: (k) => { delete store[k]; }
  },
  fetchJSON: async (url) => {
    const path = url.replace('https://api.themoviedb.org/3', '').split('?')[0];
    calls.push(path);
    const r = answers[path];
    if (!r) throw new Error('HTTP 404');
    return r;
  }
});
for (const f of ['util', 'people', 'library', 'progress', 'seen', 'media', 'providers', 'tonight', 'related']) {
  vm.runInContext(fs.readFileSync(`src/js/core/${f}.js`, 'utf8'), ctx, { filename: f });
}
const { Related, Seen, Library, People } = ctx;
const plain = (o) => JSON.parse(JSON.stringify(o));

const m = (id, date, o = {}) => ({ id, title: 'Film ' + id, release_date: date, poster_path: `/${id}.jpg`, ...o });
const tv = (id, o = {}) => ({ id, name: 'Serie ' + id, first_air_date: '2020-01-01', poster_path: `/${id}.jpg`, ...o });
function reset() {
  for (const k in store) delete store[k];
  store.tmdbKey = '"chiave"';
  Library.data = null; Related.learning = null;
  calls = [];
  answers = {
    '/find/tt0002': { movie_results: [{ id: 2 }], tv_results: [] },
    '/movie/2': {
      belongs_to_collection: { id: 9 },
      recommendations: { results: [m(3, '2017-01-01'), m(20, '2015-01-01'), m(2, '2014-01-01'), m(21, '2016-01-01', { poster_path: null })] },
      similar: { results: [m(20, '2015-01-01'), m(22, '2012-01-01'), m(23, '2012-01-01', { adult: true })] }
    },
    '/collection/9': { name: 'Porto Cenere - Collezione', parts: [m(4, ''), m(3, '2017-01-01'), m(1, '2011-01-01'), m(2, '2014-01-01'), m(5, '2999-01-01')] }
  };
}
let n = 0;
async function test(name, fn) {
  reset();
  try { await fn(); n++; } catch (e) { console.error('✘ ' + name); throw e; }
}
const film = { id: 'tt0002', type: 'movie' };
const keys = (l) => plain(l).map((i) => i.key);

await test('saga in ordine di uscita, senza data in fondo', async () => {
  const r = await Related.load(film);
  assert.equal(r.key, 'movie:2');
  assert.equal(r.saga.name, 'Porto Cenere');
  assert.deepEqual(keys(r.saga.items), ['movie:1', 'movie:2', 'movie:3', 'movie:5', 'movie:4']);
  assert.deepEqual(plain(r.saga.items).map((i) => i.soon), [false, false, false, true, true]);
});
await test('simili senza doppioni, capitoli della saga, titolo aperto e titoli senza locandina', async () => {
  assert.deepEqual(keys((await Related.load(film)).similar), ['movie:20', 'movie:22']);
});
await test('gli id IMDb delle locandine non si chiedono in anticipo', async () => {
  await Related.load(film);
  assert.deepEqual(calls, ['/find/tt0002', '/movie/2', '/collection/9']);
  calls = [];
  answers['/movie/20/external_ids'] = { imdb_id: 'tt0020' };
  assert.equal(await Related.imdb({ key: 'movie:20' }), 'tt0020');
  assert.equal(await Related.imdb({ key: 'movie:20' }), 'tt0020');
  assert.deepEqual(calls, ['/movie/20/external_ids']);
  answers['/movie/22/external_ids'] = { imdb_id: null };
  assert.equal(await Related.imdb({ key: 'movie:22' }), null);
});
await test('senza chiave, o se TMDB non conosce il titolo, niente righe', async () => {
  answers['/find/tt0404'] = { movie_results: [], tv_results: [] };
  assert.equal(await Related.load({ id: 'tt0404', type: 'movie' }), null);
  assert.equal(await Related.load({ id: 'kitsu:1', type: 'series' }), null);
  delete store.tmdbKey; calls = [];
  assert.equal(await Related.load(film), null);
  assert.deepEqual(calls, []);
});
await test('saga irraggiungibile o con un solo film: restano i simili', async () => {
  answers['/collection/9'].parts = [m(2, '2014-01-01')];
  assert.equal((await Related.load(film)).saga, null);
  delete answers['/collection/9'];
  const r = await Related.load(film);
  assert.equal(r.saga, null);
  assert.deepEqual(keys(r.similar), ['movie:3', 'movie:20', 'movie:22']);
});
await test('le serie non hanno saga', async () => {
  answers['/find/tt0007'] = { movie_results: [], tv_results: [{ id: 7 }] };
  answers['/tv/7'] = { recommendations: { results: [tv(8), tv(7)] } };
  const r = await Related.load({ id: 'tt0007', type: 'series' });
  assert.equal(r.saga, null);
  assert.deepEqual(keys(r.similar), ['series:8']);
});
await test('nome della saga', () => {
  for (const [a, b] of [['Harry Potter - Collezione', 'Harry Potter'], ['Star Wars Collection', 'Star Wars'], ['La saga di Rocky', 'Rocky'],
    ['Collezione James Bond', 'James Bond'], ['Il padrino (Collezione)', 'Il padrino'], ['The Conjuring', 'The Conjuring']]) assert.equal(Related.sagaName(a), b);
});
await test('visti: tutti i presenti, solo qualcuno, Stremio', async () => {
  store.people = JSON.stringify([{ id: 'p1', name: 'Anna', color: '#111' }, { id: 'p2', name: 'Marco', color: '#222' }]);
  store.sofa = '["p1","p2"]';
  store.seen = JSON.stringify({ p1: { tt0001: { '': 5 }, tt0003: { '': 5 } }, p2: { tt0001: { '': 5 } }, p3: { tt0099: { '': 5 } } });
  store.library = JSON.stringify([{ id: 'tt0005', type: 'movie', seen: true }, { id: 'tt0006', type: 'movie', seen: false, offset: 9000 }]);
  for (const i of [1, 3, 5]) answers[`/find/tt000${i}`] = { movie_results: [{ id: i }] };
  assert.deepEqual(plain(Related.marks()), {});
  let more = 0;
  await Related.learn(() => more++);
  assert.equal(more, 1);
  assert.deepEqual(plain(Related.marks()), {
    'movie:1': { all: true, who: ['p1', 'p2'] }, 'movie:3': { all: false, who: ['p1'] }, 'movie:5': { all: false, who: ['p1'] }
  });
  calls = [];
  await Related.learn(() => {});
  assert.deepEqual(calls, []);   // si cercano una volta sola
  People.toggle('p1');
  assert.deepEqual(plain(Related.marks()), { 'movie:1': { all: true, who: ['p2'] } });
});
await test('se TMDB non risponde i visti si riprovano la volta dopo', async () => {
  Seen.set('tt0001', ['tt0001'], true);
  await Related.learn(() => {});
  assert.equal(Related.ids().tt0001, undefined);
  answers['/find/tt0001'] = { movie_results: [{ id: 1 }] };
  await Related.learn(() => {});
  assert.equal(Related.ids().tt0001, 'movie:1');
});
console.log(`✔ saghe e titoli simili: ${n} test superati`);
