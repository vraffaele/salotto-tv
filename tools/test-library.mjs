#!/usr/bin/env node
// Test della libreria di Stremio (src/js/core/library.js) e di come si unisce ai progressi del TV, con un server finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
let calls, answer;
const ctx = vm.createContext({
  Store: {
    get: (k, d) => (k in store ? JSON.parse(store[k]) : d),
    set: (k, v) => { store[k] = JSON.stringify(v); },
    del: (k) => { delete store[k]; },
    raw: (fn) => fn()
  },
  Log: { info() {}, error() {} }, Addons: { setAll() {} },
  postJSON: async (url, body) => { calls.push([url.replace('https://api.strem.io/api/', ''), body]); return answer(body); }
});
for (const f of ['core/util', 'core/account', 'core/people', 'core/library', 'core/progress', 'core/seen', 'core/media', 'core/tonight', 'screens/common']) {
  vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
}
const { Library, Progress, Seen, Tonight, Account } = ctx;

const HOUR = 3600e3, now = Date.now(), ago = (h) => new Date(now - h * HOUR).toISOString();
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
/* voce come la manda Stremio; h: ore dall'ultima visione */
const item = (id, type, h, state = {}, o = {}) => ({
  _id: id, name: 'N ' + id, type, poster: '', removed: false, temp: false, _ctime: ago(900), _mtime: ago(h),
  state: { lastWatched: ago(h), timeWatched: 0, timeOffset: 0, overallTimeWatched: 0, timesWatched: 0, flaggedWatched: 0, duration: 0, video_id: null, watched: null, noNotif: false, ...state }, ...o
});
const film = (id, h, min, o) => item(id, 'movie', h, { timeOffset: min * 60000, duration: 6000000, video_id: id }, o);
const ep = (id, s, e, h, ms = 600000, o) => item(id, 'series', h, { timeOffset: ms, duration: 2400000, video_id: `${id}:${s}:${e}` }, o);
/* punto salvato dal TV */
function mine(videoId, h, o = {}) {
  const all = JSON.parse(store.progress || '{}'), metaId = videoId.split(':')[0], isSeries = videoId !== metaId;
  all[videoId] = { metaId, videoId, type: isSeries ? 'series' : 'movie', isSeries, name: 'TV', label: '', time: 300, duration: 6000, finished: false, updated: now - h * HOUR, ...o };
  store.progress = JSON.stringify(all);
}
const load = async (...items) => { answer = () => ({ result: items }); Library.at = 0; return Library.pull(); };
const cont = () => Progress.continueList().map((e) => e.metaId + '@' + e.time);
const serie = (id, n) => ({ id, type: 'series', videos: Array.from({ length: n }, (_, i) => ({ id: `${id}:1:${i + 1}`, season: 1, episode: i + 1, released: ago(1000) })) });
const next = (m) => { const x = Seen.next(m); return x.video.id + '@' + x.startAt; };

let n = 0;
const test = async (name, fn) => {
  for (const k in store) delete store[k];
  Library.clear(); store.authKey = '"chiave"'; calls = [];
  await fn(); n++; console.log('  ✔ ' + name);
};

await test('libreria: salvati, dal più recente, divisi tra film e serie', async () => {
  assert.equal(await load(item('tt1', 'movie', 9), item('tt2', 'series', 3), item('tt3', 'movie', 5)), true);
  same(Library.saved('all').map((x) => x.id), ['tt2', 'tt3', 'tt1']);
  same(Library.saved('movie').map((x) => x.id), ['tt3', 'tt1']);
  same(Library.saved('series').map((x) => x.id), ['tt2']);
});
await test('fuori i titoli tolti, i canali in diretta e quelli guardati senza salvarli', async () => {
  await load(film('tt1', 1, 20, { removed: true }), item('c1', 'tv', 1), item('o1', 'other', 1),
    film('tt4', 1, 20, { behaviorHints: { isLive: true } }), film('tt5', 2, 20, { removed: true, temp: true }), null, {});
  same(Library.saved('all'), []);
  same(cont(), ['tt5@1200']);   // guardato senza salvarlo: solo in "Continua a guardare"
});
await test('i punti di Stremio compaiono in "Continua a guardare", in ordine con quelli del TV', async () => {
  mine('tt7', 2);
  await load(film('tt1', 1, 20), ep('tt2', 2, 5, 3));
  same(cont(), ['tt1@1200', 'tt7@300', 'tt2@600']);
  const e = Progress.continueList()[2];
  same([e.label, e.videoId, e.isSeries, e.duration], ['S02E05', 'tt2:2:5', true, 2400]);
});
await test('stesso titolo iniziato anche qui: vale il più recente, in tutti e due i versi', async () => {
  mine('tt1', 5); mine('tt2', 1);
  await load(film('tt1', 2, 20), film('tt2', 5, 20));
  same(cont(), ['tt2@300', 'tt1@1200']);
  assert.equal(Progress.get('tt1').time, 1200);
  assert.equal(Progress.get('tt2').time, 300);
});
await test('serie: si riprende l\'episodio giusto, anche se è solo "il prossimo"', async () => {
  await load(ep('tt2', 1, 4, 1), ep('tt3', 1, 3, 1, 1));
  assert.equal(next(serie('tt2', 6)), 'tt2:1:4@600');
  assert.equal(next(serie('tt3', 6)), 'tt3:1:3@0');
});
await test('episodio segnato qui dopo averlo guardato là: si passa al successivo e la Home lo sa', async () => {
  await load(ep('tt2', 1, 4, 1));
  const m = serie('tt2', 6);
  Seen.mark('tt2', ['tt2:1:4'], true);
  assert.equal(next(m), 'tt2:1:5@0');
  Progress.setNext('tt2', 'S01E05', 'next');
  same(Progress.continueList().map((e) => e.next.label), ['S01E05']);
  Seen.mark('tt2', ['tt2:1:4'], false);
  assert.equal(next(m), 'tt2:1:4@600');
});
await test('film segnato come visto: esce da "Continua"; tolta la spunta, torna', async () => {
  await load(film('tt1', 1, 20));
  Seen.mark('tt1', ['tt1'], true); same(cont(), []);
  Seen.mark('tt1', ['tt1'], false); same(cont(), ['tt1@1200']);
});
await test('film finito su Stremio dopo averlo lasciato a metà qui: non si propone più', async () => {
  mine('tt1', 5); mine('tt2', 1);
  await load(item('tt1', 'movie', 1, { timesWatched: 1 }), item('tt2', 'movie', 5, { timesWatched: 1 }));
  same(cont(), ['tt2@300']);
});
await test('"Togli da Continua" vale finché il titolo non viene guardato di nuovo', async () => {
  await load(film('tt1', 5, 20));
  Progress.hideMeta('tt1'); same(cont(), []);
  await load(film('tt1', 5, 20)); same(cont(), []);
  await load(film('tt1', 1, 30)); same(cont(), ['tt1@1800']);
});
await test('non entra nei progressi del TV e non toglie posto alle 400 voci', async () => {
  mine('tt9', 1);
  await load(...Array.from({ length: 1500 }, (_, i) => film('tt' + (100 + i), i + 2, 20)));
  same(Object.keys(JSON.parse(store.progress)), ['tt9']);
  assert.equal(JSON.parse(store.library).length, 1000);
  assert.equal(Progress.continueList().length, 20);
});
await test('si legge soltanto: una sola richiesta, sempre datastoreGet', async () => {
  await load(ep('tt2', 1, 4, 1));
  Seen.mark('tt2', ['tt2:1:4'], true); Progress.hideMeta('tt2');
  Progress.save({ metaId: 'tt2', videoId: 'tt2:1:5', isSeries: true, time: 100, duration: 2000 });
  assert.equal(await Library.refresh(), false);   // letta da poco
  same(calls, [['datastoreGet', { authKey: 'chiave', collection: 'libraryItem', ids: [], all: true }]]);
});
await test('Stremio non risponde o la sessione è scaduta: resta la copia di prima', async () => {
  await load(film('tt1', 1, 20));
  answer = () => ({ error: { code: 1, message: 'Session does not exist' } });
  await assert.rejects(Library.pull(), /Session/);
  assert.equal(Library.error, 'Session does not exist');
  same(cont(), ['tt1@1200']);
  assert.equal(await load(film('tt1', 1, 20)), false);   // di nuovo a posto, niente di cambiato
  assert.equal(Library.error, '');
});
await test('uscendo dall\'account sparisce, anche se una risposta era in arrivo', async () => {
  await load(film('tt1', 1, 20));
  answer = () => ({ result: [film('tt3', 1, 20)] });
  const late = Library.pull();
  Account.logout();
  assert.equal(await late, false);
  same([cont(), Library.saved('all'), 'library' in store], [[], [], false]);
  assert.equal(await Library.pull(), false);
});
await test('"Stasera cosa guardo?" salta i titoli iniziati o visti su Stremio', async () => {
  await load(film('tt1', 1, 20), item('tt2', 'movie', 1, { timesWatched: 1 }), item('tt3', 'movie', 1));
  same(Object.keys(Tonight.watched()).sort(), ['tt1', 'tt2']);
});

console.log(`✔ libreria di Stremio: ${n} test superati`);
