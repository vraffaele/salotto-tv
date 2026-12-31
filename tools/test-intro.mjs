#!/usr/bin/env node
// Test di "Salta sigla" (src/js/core/intro.js e il pulsante nel player) con rete e AVPlay finti.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const els = {};
const $ = (id) => els[id] || (els[id] = {
  on: new Set(), style: {},
  classList: {
    add: (c) => els[id].on.add(c), remove: (c) => els[id].on.delete(c), contains: (c) => els[id].on.has(c),
    toggle: (c, v) => (v ? els[id].on.add(c) : els[id].on.delete(c))
  }
});
let saved = {}, net = {}, asked = [], seeks = [], prepared, listener, timers = [];
const avplay = {
  open() {}, stop() {}, close() {}, play() {}, pause() {}, setListener(l) { listener = l; }, setDisplayRect() {}, setDisplayMethod() {},
  setSilentSubtitle() {}, setSelectTrack() {}, getDuration: () => 3600000, getTotalTrackInfo: () => [],
  prepareAsync(ok) { prepared = ok; }, seekTo(ms, ok, ko) { seeks.push({ ms, ok, ko }); }
};
const ctx = vm.createContext({
  window: { webapis: { avplay } }, webapis: { avplay }, $, KEY: { ENTER: 13, RIGHT: 39, PLAYPAUSE: 10252 }, isBackKey: (k) => k === 10009,
  Store: { get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; } }, Log: { info() {}, error() {} },
  WaitCard: { isOpen: () => false, close() {} }, Refract: { report() {}, markWatched() {} }, Progress: { save() {} },
  Addons: { subtitles: async () => [] }, Nav: { blur() {}, setScope() {} },
  artFor: () => ({}), setTitle() {}, fmtTime: () => '', clockText: () => '', sortSubs: (l) => l, langIs: () => false, epLabel: () => '',
  SubStyle: { apply() {} },
  fetchJSON: async (url) => {
    asked.push(url);
    const r = net[new URL(url).host];
    if (r === undefined) throw new Error('HTTP 404');
    return r;
  },
  setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout() {}, setInterval: () => 0, clearInterval() {}
});
for (const f of ['core/intro', 'player/player']) vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
const { Player, Intro } = ctx;

const A = 'api.introdb.app', B = 'api.theintrodb.org';
const EP = { url: 'x', type: 'series', videoId: 'tt0944947:1:2', video: { season: 1, episode: 2 }, meta: { id: 'tt0944947', tvdb_id: 121361 } };
const wait = () => new Promise((ok) => setImmediate(ok));
const plain = (x) => JSON.parse(JSON.stringify(x));
const find = async (p = EP, ms = 3600000) => plain(await Intro.find(p, ms));
const shown = () => $('p-intro').on.has('show');
const at = (ms) => { listener.oncurrentplaytime(ms); return shown(); };
const key = (k) => Player.onKey({ keyCode: k });
async function play(p = {}) {
  Player.start({ ...EP, ...p });
  prepared();
  await wait();
}

let n = 0;
const test = async (name, fn) => {
  saved = {}; net = {}; asked = []; seeks = []; timers = []; Intro.cache = {};
  $('p-next').on.clear();
  await fn(); n++; console.log('  ✔ ' + name);
};

const ASK_A = `https://${A}/segments?imdb_id=tt0944947&season=1&episode=2`;
const ASK_B = `https://${B}/v4/media?tvdb_id=121361&season=1&episode=2&duration_ms=3600000`;
await test('dati: TheIntroDB per primo, con la durata del video; senza inizio parte da zero', async () => {
  net[B] = { intro: [{ start_ms: null, end_ms: 105072 }], credits: [{ start_ms: 3251053, end_ms: null }] };
  assert.deepEqual(await find(), [{ start: 0, end: 105072 }]);
  assert.deepEqual(asked, [ASK_B]);
});
await test('dati: senza id TheTVDB si usa quello IMDb, senza durata non la si manda', async () => {
  net[B] = { intro: [{ start_ms: 0, end_ms: 9000 }] };
  await find({ ...EP, meta: { id: 'tt0944947' } }, 0);
  assert.deepEqual(asked, [`https://${B}/v4/media?imdb_id=tt0944947&season=1&episode=2`]);
});
await test('dati: se TheIntroDB non ha la sigla, o non risponde, si chiede a IntroDB', async () => {
  net[A] = { intro: { start_sec: 6, end_sec: 105, start_ms: 6000, end_ms: 105000 }, no_intro: false };
  for (const first of [{ credits: [] }, undefined]) {
    net[B] = first; asked = []; Intro.cache = {};
    assert.deepEqual(await find(), [{ start: 6000, end: 105000 }]);
    assert.deepEqual(asked, [ASK_B, ASK_A]);
  }
  net[A] = { intro: null, no_intro: true }; Intro.cache = {};
  assert.deepEqual(await find(), []);
});
await test('dati: tempi senza senso o servizi spenti danno un elenco vuoto, e poi si riprova', async () => {
  for (const intro of [[{ start_ms: 5000, end_ms: null }], [{ start_ms: 9000, end_ms: 4000 }], [null], [], undefined]) {
    net[B] = { intro }; Intro.cache = {};
    assert.deepEqual(await find(), []);
  }
  net = {}; Intro.cache = {};
  assert.deepEqual(await find(), []);
  net[A] = { intro: { start_ms: 0, end_ms: 9000 } };
  assert.equal((await find()).length, 1);
});
await test('dati: lo stesso episodio si chiede una volta sola, un\'altra versione di nuovo', async () => {
  net[B] = { intro: [{ start_ms: 0, end_ms: 9000 }] };
  await Promise.all([find(), find()]);
  await find();
  assert.equal(asked.length, 1);
  net[B] = { intro: [{ start_ms: 0, end_ms: 9000 }] };
  await find(EP, 3450000);
  assert.ok(asked.pop().endsWith('duration_ms=3450000'));
});
await test('nessuna richiesta da spento, per i film, la diretta e gli id con un\'altra numerazione', async () => {
  await find({ type: 'movie', videoId: 'tt1', meta: {} });
  await find({ live: true, url: 'canale' });
  await find({ ...EP, videoId: 'kitsu:1:2' });
  Intro.setEnabled(false);
  await find();
  assert.deepEqual(asked, []);
});

const INTRO = { intro: { start_ms: 60000, end_ms: 150000 } };
await test('pulsante: compare all\'inizio della sigla, sparisce alla fine e non salta da solo', async () => {
  net[A] = INTRO;
  await play();
  assert.deepEqual([59000, 60000, 148000, 150000].map(at), [false, true, true, false]);
  assert.equal(seeks.length, 0);
});
await test('pulsante: OK va subito alla fine; se il TV atterra poco prima non ricompare, tornando indietro sì', async () => {
  net[A] = INTRO;
  await play();
  at(70000);
  assert.equal(key(13), true);
  assert.equal(seeks[0].ms, 149000);
  at(70500);
  assert.deepEqual([shown(), $('p-intro-t').textContent], [true, 'Salto…'], 'durante il salto lo dice');
  key(13); key(13); key(13);
  assert.deepEqual([Player.state, seeks.length], ['playing', 1], 'altri OK non mettono in pausa e non saltano ancora');
  seeks[0].ok();
  key(13);
  assert.deepEqual([Player.state, shown()], ['playing', false], 'nemmeno appena arrivati');
  Player.okFrom = 0;
  assert.equal(at(144000), false);
  assert.equal(at(70000), true);
  assert.equal(Player.state, 'playing');
});
await test('pulsante: se il salto non riesce si può riprovare', async () => {
  net[A] = INTRO;
  await play();
  at(70000); key(13); seeks[0].ko('errore');
  assert.equal(at(71000), true);
  key(13);
  assert.equal(seeks.length, 2);
});
await test('pulsante: gli altri tasti fanno quello che fanno sempre; in pausa OK riprende', async () => {
  net[A] = INTRO;
  await play();
  at(70000);
  key(39);
  assert.equal(Player.pendingSeek, 80000);
  timers.filter((t) => t.ms === 700).pop().fn(); seeks[0].ok();
  assert.equal(at(80000), true);
  key(10252);
  assert.deepEqual([Player.state, shown()], ['paused', false]);
  key(13);
  assert.deepEqual([Player.state, shown(), seeks.length], ['playing', true, 1]);
});
await test('pulsante: fuori dalla sigla OK mette in pausa', async () => {
  net[A] = INTRO;
  await play();
  at(200000); key(13);
  assert.equal(Player.state, 'paused');
  assert.equal(seeks.length, 0);
});
await test('pulsante: mai insieme al prossimo episodio, nei menu o prima che finisca il salto al punto di ripresa', async () => {
  net[A] = INTRO;
  await play({ startAt: 65 });
  assert.equal(at(65000), false);
  seeks[0].ok();
  assert.equal(at(65500), true);
  $('p-next').on.add('show');
  assert.equal(at(66000), false);
  $('p-next').on.clear();
  Player.menuOpen = true;
  assert.equal(at(66500), false);
  Player.closeMenu();
  assert.equal(shown(), true);
});
await test('pulsante: niente se la sigla finirebbe oltre il video, e niente dati di un altro episodio', async () => {
  net[A] = { intro: { start_ms: 0, end_ms: 4000000 } };
  await play();
  assert.equal(at(5000), false);
  net[A] = INTRO;
  Player.start({ ...EP, videoId: 'tt0944947:1:3' });
  Player.start({ url: 'film', type: 'movie', videoId: 'tt1', meta: { id: 'tt1' } });
  prepared(); await wait();
  assert.equal(at(70000), false);
});
await test('avvio: il video parte anche se i servizi non rispondono', async () => {
  const real = ctx.fetchJSON;
  ctx.fetchJSON = () => new Promise(() => {});
  await play();
  assert.equal(Player.state, 'playing');
  assert.equal(at(70000), false);
  ctx.fetchJSON = real;
});

console.log(`✔ Salta sigla: ${n} test superati`);
