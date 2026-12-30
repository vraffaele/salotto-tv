#!/usr/bin/env node
// Test di "Stasera cosa guardo?" (src/js/core/tonight.js) con un TMDB finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
const ctx = vm.createContext({
  Store: { get: (k, d) => (k in store ? JSON.parse(store[k]) : d), set: (k, v) => { store[k] = JSON.stringify(v); } },
  Progress: { all: () => ctx.progress }, progress: {}, Seen: { titles: () => [] }, Library: { started: () => [] },
  Log: { info() {}, error() {} }, fetchJSON() {}, localStorage: {},
  artFor: (m) => ({ logo: 'metahub/' + m.id })
});
for (const f of ['people', 'providers', 'tonight']) vm.runInContext(fs.readFileSync(`src/js/core/${f}.js`, 'utf8'), ctx, { filename: f });
const { Services, Tonight } = ctx;

let calls, included, results, failing;
Services.tmdb = async (path) => {
  calls.push(path);
  const u = new URL('http://x' + path);
  if (failing) throw new Error('HTTP 500');
  if (u.pathname.startsWith('/discover/')) {
    const mine = u.searchParams.has('with_watch_providers');
    return { total_pages: 1, results: results(mine).map((id) => ({ id, backdrop_path: '/b.jpg', genre_ids: id === 99 ? [99] : [18] })) };
  }
  const id = +u.pathname.split('/')[2], tv = u.pathname.startsWith('/tv/');
  return {
    id, title: tv ? undefined : 'Film ' + id, name: tv ? 'Serie ' + id : undefined, original_title: id === 1 ? 'Film 1' : 'Movie',
    imdb_id: id === 7 ? null : 'tt000' + id, runtime: 100, vote_average: 7.25, release_date: '2020-01-01', backdrop_path: '/b.jpg',
    'watch/providers': { results: { IT: included.includes(id) ? { flatrate: [{ provider_id: 8, provider_name: 'Netflix' }] } : { rent: [{ provider_id: 8, provider_name: 'Netflix' }] } } }
  };
};
function reset(o = {}) {
  for (const k in store) delete store[k];
  calls = []; failing = false; ctx.progress = {};
  included = o.included || []; results = o.results;
  store.myServices = JSON.stringify(o.mine || []);
}
const t = (k) => Tonight.TIMES.find((x) => x.key === k), g = (k) => Tonight.GENRES.find((x) => x.key === k);
const ids = (items) => [...items].map((i) => i.id).sort();
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('  ✔ ' + name); };

await test('la ricerca filtra per durata, genere e servizi scelti in Italia', async () => {
  reset({ mine: ['netflix', 'prime'] });
  const q = new URL('http://x' + Tonight.path(t('mid'), g('thriller'), true, 1));
  assert.equal(q.pathname, '/discover/movie');
  assert.equal(q.searchParams.get('with_runtime.lte'), '125');
  assert.equal(q.searchParams.get('with_genres'), '53|80');
  assert.equal(q.searchParams.get('watch_region'), 'IT');
  assert.equal(q.searchParams.get('with_watch_providers'), '8|1796|175|119|9|2100');
  const s = new URL('http://x' + Tonight.path(t('ep'), g('thriller'), false, 1));
  assert.equal(s.pathname, '/discover/tv');
  assert.equal(s.searchParams.get('with_genres'), '80|9648');
  assert.equal(s.searchParams.has('with_watch_providers'), false);
});
await test('prima i titoli inclusi; gli altri solo per arrivare a tre', async () => {
  reset({ mine: ['netflix'], included: [1, 2], results: (mine) => (mine ? [1, 2, 3] : [1, 2, 4, 5]) });
  const r = await Tonight.pick(t('mid'), g('drama'), 3);
  assert.equal(r.length, 3);
  assert.deepEqual(ids(r.slice(0, 2)), ['tt0001', 'tt0002']);
  assert.equal(r[0].services[0].key, 'netflix');
  assert.equal(r[2].services.length, 0);
});
await test('niente titoli già visti, scartati o senza id IMDb', async () => {
  reset({ results: () => [1, 2, 3, 7, 8] });
  ctx.progress = { v: { metaId: 'tt0001' } };
  Tonight.dismiss({ key: 'movie:2' });
  assert.deepEqual(ids(await Tonight.pick(t('mid'), g('drama'), 3)), ['tt0003', 'tt0008']);
});
await test('quelli appena proposti tornano solo se non c\'è altro', async () => {
  reset({ results: () => [1, 2, 3, 4, 5, 6] });
  const a = ids(await Tonight.pick(t('mid'), g('drama'), 3)), b = ids(await Tonight.pick(t('mid'), g('drama'), 3));
  assert.deepEqual([...a, ...b].sort(), ['tt0001', 'tt0002', 'tt0003', 'tt0004', 'tt0005', 'tt0006']);
  assert.equal((await Tonight.pick(t('mid'), g('drama'), 3)).length, 3);
});
await test('"Sorprendimi" salta i documentari, "Documentario" no', async () => {
  reset({ results: () => [99] });
  assert.equal((await Tonight.pick(t('mid'), g('any'), 3)).length, 0);
  assert.equal((await Tonight.pick(t('mid'), g('docu'), 3)).length, 1);
});
await test('logo di MetaHub solo se il titolo italiano è quello originale', async () => {
  reset({ results: () => [1, 2] });
  const r = await Tonight.pick(t('mid'), g('drama'), 2);
  assert.equal(r.find((i) => i.id === 'tt0001').logo, 'metahub/tt0001');
  assert.equal(r.find((i) => i.id === 'tt0002').logo, '');
});
await test('gli errori di TMDB arrivano a chi chiama', async () => {
  reset({ results: () => [1] });
  failing = true;
  await assert.rejects(Tonight.pick(t('mid'), g('drama'), 3), /HTTP 500/);
});
console.log(`✔ stasera cosa guardo: ${n} test superati`);
