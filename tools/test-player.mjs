#!/usr/bin/env node
// Test dei sottotitoli (scelta automatica e aspetto, src/js/player/) con un AVPlay finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const el = { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {} };
const subsOn = new Set();
const subsEl = {
  classList: { toggle: (c, on) => (on ? subsOn.add(c) : subsOn.delete(c)) }, style: {}, lines: 1,
  get offsetHeight() { return this.lines * parseInt(this.style.lineHeight, 10); }
};
const textEl = {}, byId = { 'p-subs': subsEl, 'p-subs-t': textEl }, saved = {};
let tracks, prepared, subsReady, listener;
const avplay = {
  open() {}, stop() {}, close() {}, play() {}, setListener(l) { listener = l; }, setDisplayRect() {}, setDisplayMethod() {},
  setSilentSubtitle() {}, setSelectTrack() {}, getDuration: () => 0,
  prepareAsync(ok) { prepared = ok; }, getTotalTrackInfo: () => tracks
};
const ctx = vm.createContext({
  window: { webapis: { avplay } }, webapis: { avplay }, $: (id) => byId[id] || el,
  Store: { get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; } }, Log: { info() {}, error() {} },
  Addons: { subtitles: () => new Promise((ok) => { subsReady = ok; }) },
  artFor: () => ({}), setTitle() {}, pad2: String, fmtTime: () => '', toast() {}, fetchText: async () => '',
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}
});
for (const f of ['core/media', 'player/subtitles', 'player/substyle', 'player/player']) vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
const { Player, SubStyle } = ctx;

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

const look = () => [subsEl.style.fontSize, subsEl.style.lineHeight, [...subsOn].sort().join(' ')];
await test('aspetto: senza scelte, o con dati non validi, resta quello di sempre', async () => {
  for (const s of [undefined, null, 'x', {}, { size: 'enorme', color: 7 }]) {
    if (s === undefined) delete saved.subStyle; else saved.subStyle = s;
    Player.setSubText('Ciao');
    assert.deepEqual(look(), ['48px', '62px', '']);
  }
});
await test('aspetto: la scelta è salvata e vale per i sottotitoli esterni e per quelli nel file', async () => {
  delete saved.subStyle;
  SubStyle.set('size', 'large'); SubStyle.set('color', 'yellow'); SubStyle.set('bg', 'box'); SubStyle.set('pos', 'high');
  assert.deepEqual({ ...saved.subStyle }, { size: 'large', color: 'yellow', bg: 'box', pos: 'high' });
  const want = ['60px', '77px', 'sub-box sub-high sub-yellow'];
  await film('eng', false);
  for (const send of [
    () => { Player.subs.cues = [{ s: 0, e: 9e9, t: 'Esterno' }]; Player.updateExternalSub(); return 'Esterno'; },
    () => { Player.subs.mode = 'embedded'; listener.onsubtitlechange(2000, '<i>Nel file</i>'); return 'Nel file'; }
  ]) {
    subsOn.clear(); subsEl.style = {};
    const text = send();
    assert.equal(textEl.textContent, text);
    assert.deepEqual(look(), want);
  }
});
await test('aspetto: con troppe righe il testo si rimpicciolisce', async () => {
  SubStyle.set('size', 'xlarge');
  subsEl.lines = 3; Player.setSubText('a');
  assert.equal(subsEl.style.fontSize, '74px');
  subsEl.lines = 8; Player.setSubText('b');
  assert.ok(subsEl.offsetHeight <= SubStyle.MAX_H);
  subsEl.lines = 1;
});
await test('aspetto: la frase di prova compare solo mentre lo si regola', async () => {
  Player.styleOpen = true;
  Player.setSubText('');
  assert.equal(textEl.textContent, SubStyle.SAMPLE);
  Player.closeStyle();
  assert.equal(textEl.textContent, '');
  assert.equal(subsEl.style.display, 'none');
});

console.log(`✔ Player: ${n} test superati`);
