#!/usr/bin/env node
// Test della scelta automatica dei sottotitoli (src/js/player/player.js) con un AVPlay finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const el = { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {} };
let tracks, prepared, subsReady;
const avplay = {
  open() {}, stop() {}, close() {}, play() {}, setListener() {}, setDisplayRect() {}, setDisplayMethod() {},
  setSilentSubtitle() {}, setSelectTrack() {}, getDuration: () => 0,
  prepareAsync(ok) { prepared = ok; }, getTotalTrackInfo: () => tracks
};
const ctx = vm.createContext({
  window: { webapis: { avplay } }, webapis: { avplay }, $: () => el,
  Store: { get: (k, d) => d }, Log: { info() {}, error() {} },
  Addons: { subtitles: () => new Promise((ok) => { subsReady = ok; }) },
  artFor: () => ({}), setTitle() {}, pad2: String, parseSubs: () => [], fmtTime: () => '', toast() {}, fetchText: async () => '',
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}
});
for (const f of ['core/media', 'player/player']) vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
const { Player } = ctx;

const wait = () => new Promise((ok) => setImmediate(ok));
const sendTracks = (lang) => {
  tracks = [{ type: 'VIDEO', index: 0, extra_info: '{}' }, { type: 'AUDIO', index: 1, extra_info: JSON.stringify({ language: lang }) }];
  prepared();
};
const sendSubs = async (list) => { subsReady(list); await wait(); };
const ITA = () => [{ lang: 'eng', url: 'e' }, { lang: 'ita', url: 'i' }];

// Avvia un film e restituisce la modalità dei sottotitoli dopo l'arrivo di tracce e sottotitoli esterni.
async function film(lang, subsFirst, subs = ITA()) {
  Player.start({ url: 'film', type: 'movie', videoId: 'tt1' });
  if (subsFirst) await sendSubs(subs);
  sendTracks(lang);
  if (!subsFirst) await sendSubs(subs);
  return Player.subs.mode;
}
function live() {
  Player.start({ url: 'canale', live: true });
  sendTracks('');
}
let n = 0;
const test = async (name, fn) => { Player.wantExternalLang = null; await fn(); n++; console.log('  ✔ ' + name); };

for (const first of [true, false]) {
  const when = first ? ' (sottotitoli prima delle tracce)' : ' (sottotitoli dopo le tracce)';
  await test('audio italiano: niente sottotitoli' + when, async () => {
    assert.equal(await film('ita', first), 'none');
  });
  await test('audio italiano dopo un canale senza lingua: niente sottotitoli' + when, async () => {
    live();
    assert.equal(await film('ita', first), 'none');
  });
  await test('audio italiano dopo un film inglese senza sottotitoli adatti: niente sottotitoli' + when, async () => {
    assert.equal(await film('eng', first, []), 'none');
    assert.equal(await film('ita', first), 'none');
  });
  await test('audio inglese: partono i sottotitoli italiani' + when, async () => {
    live();
    assert.equal(await film('eng', first), 'external');
    assert.equal(Player.subs.external[+Player.subs.activeKey.slice(4)].lang, 'ita');
  });
}

console.log(`✔ Player: ${n} test superati`);
