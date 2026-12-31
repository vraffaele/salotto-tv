#!/usr/bin/env node
// Test dell'avviso con le qualità del video: cosa dire (src/js/core/quality.js) e quando (src/js/player/player.js).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

function node() {
  const on = new Set();
  return {
    style: {}, kids: [], set innerHTML(v) { this.kids = []; }, appendChild(k) { this.kids.push(k); },
    classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle: (c, v) => (v ? on.add(c) : on.delete(c)), contains: (c) => on.has(c) }
  };
}
const byId = {}, $ = (id) => (byId[id] = byId[id] || node());
let tracks, current, prepared, listener, timers = [];
const avplay = {
  open() {}, stop() {}, close() {}, play() {}, pause() {}, setListener(l) { listener = l; }, setDisplayRect() {}, setDisplayMethod() {},
  setSilentSubtitle() {}, setSelectTrack() {}, getDuration: () => 5400000, prepareAsync(ok) { prepared = ok; },
  getTotalTrackInfo: () => tracks, getCurrentStreamInfo: () => current
};
const ctx = vm.createContext({
  window: { webapis: { avplay } }, webapis: { avplay }, $,
  h: (tag, cls, text) => Object.assign(node(), { className: cls, textContent: text }),
  Store: { get: (k, d) => d, set() {} }, Log: { info() {}, error() {} }, WaitCard: { isOpen: () => false, close() {} },
  Addons: { subtitles: () => new Promise(() => {}) }, Refract: { report() {} }, Progress: { save() {} }, Nav: { blur() {}, setScope() {} },
  artFor: () => ({}), setTitle() {}, pad2: String, fmtTime: () => '', clockText: () => '', toast() {}, removeEl() {},
  setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}
});
for (const f of ['core/media', 'core/streamfilter', 'core/quality', 'player/subtitles', 'player/substyle', 'player/player']) {
  vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
}
const { Player, videoQuality, streamInfo } = ctx;
Player.saveProgress = () => {};

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const say = (video, audio, txt) => videoQuality(video, audio, txt === undefined ? undefined : streamInfo(txt)).map((x) => (x.id === 'audio' ? x.over + ' ' : '') + x.name).join(' · ');
const UHD = { w: 3840, h: 2160 }, FHD = { w: 1920, h: 1080 };
const AAC = { codec: 'AAC', ch: 2 }, AC3 = { codec: 'AC3', ch: 6 }, DDP = { codec: 'EAC3', ch: 6 };

/* ---- cosa dire ---- */
test('un normale 1080p stereo non dice niente', () => assert.equal(say(FHD, AAC, 'Film 1080p WEB x264'), ''));
test('tutto insieme, nell\'ordine: risoluzione, colore, audio', () => {
  assert.equal(say(UHD, DDP, 'Film 2160p HDR10+ DDP5.1 Atmos'), '4K · HDR10+ · Dolby Atmos');
});
test('4K: conta la larghezza, anche con le misure scritte come testo', () => {
  assert.equal(say({ w: '3840', h: '1600' }, AAC, ''), '4K');
  assert.equal(say({ w: 2880, h: 2160 }, AAC, ''), '4K');
  assert.equal(say({ w: 2560, h: 1440 }, AAC, ''), '');
});
test('la descrizione dice 4K ma il video è a 1080p: non vale nemmeno per HDR e Atmos', () => {
  assert.equal(say(FHD, AAC, 'Film 4K HDR'), '');
  assert.equal(say(FHD, DDP, 'Film 4K HDR Atmos'), 'Dolby Digital+');
});
test('HDR a 1080p si dice', () => assert.equal(say(FHD, AAC, 'Film 1080p HDR'), 'HDR'));
test('Dolby Vision: da solo non si dice, con HDR si dice HDR', () => {
  assert.equal(say(UHD, AAC, 'Film 2160p DV'), '4K');
  assert.equal(say(UHD, AAC, 'Film 2160p DV HDR'), '4K · HDR');
  assert.equal(say(UHD, AAC, 'Film 2160p Dolby Vision HDR10+'), '4K · HDR10+');
});
test('audio: vale la traccia in uso, non la descrizione', () => {
  const txt = 'Film 1080p DDP5.1 Atmos ITA ENG';
  assert.equal(say(FHD, AAC, txt), '');
  assert.equal(say(FHD, AC3, txt), 'Dolby Digital');
  assert.equal(say(FHD, { codec: 'EAC3', ch: 2 }, txt), 'Dolby Digital+');
  assert.equal(say(FHD, DDP, txt), 'Dolby Atmos');
  assert.equal(say(FHD, DDP, 'Film 1080p'), 'Dolby Digital+');
});
test('audio: i nomi dei codici possono cambiare', () => {
  for (const codec of ['AC-3', 'ac3', 'ac-3']) assert.equal(say(FHD, { codec }, ''), 'Dolby Digital', codec);
  for (const codec of ['E-AC-3', 'eac3', 'ec-3', 'EC3']) assert.equal(say(FHD, { codec }, ''), 'Dolby Digital+', codec);
  for (const codec of ['DTS', 'TRUEHD', 'MP3', 'mp4a']) assert.equal(say(FHD, { codec }, 'Atmos'), '', codec);
});
test('dati mancanti: si dice solo quello che si sa', () => {
  assert.equal(say(null, null, undefined), '');
  assert.equal(say({ w: '', h: '' }, { codec: '', ch: '' }, 'Film 4K HDR Atmos'), 'HDR');
  assert.equal(say(UHD, null, undefined), '4K');
});

/* ---- quando dirlo ---- */
const track = (type, index, info) => ({ type, index, extra_info: JSON.stringify(info) });
const box = $('p-quality'), shown = () => box.classList.contains('show');
const text = () => box.kids.map((k) => k.kids[1].textContent).join(' · ');
const film = (p = {}) => ({ url: 'u', type: 'movie', videoId: 'tt1', meta: {}, stream: { info: streamInfo('2160p HDR DDP Atmos') }, ...p });
const start = (p) => {
  timers = [];
  Player.start(p);
  tracks = [track('VIDEO', 0, { fourCC: 'HEVC', Width: '3840', Height: '1600' }),
    track('AUDIO', 1, { fourCC: 'EAC3', language: 'eng', channels: '6' }), track('AUDIO', 2, { fourCC: 'AAC', language: 'fra', channels: '2' })];
  current = [{ type: 'VIDEO', index: 0 }, { type: 'AUDIO', index: 1 }];
};
const play = (p) => { start(p); prepared(); listener.oncurrentplaytime(500); };
const end = () => timers.filter((t) => t.ms === 3500).forEach((t) => t.fn());

test('compare quando il video scorre, non durante il caricamento, e sparisce da solo', () => {
  start(film());
  assert.equal(shown(), false);
  prepared();
  assert.equal(shown(), false);
  listener.oncurrentplaytime(500);
  assert.equal(shown(), true);
  assert.equal(text(), '4K · HDR · Atmos');
  end();
  assert.equal(shown(), false);
});
test('non torna dopo una pausa o altri secondi di visione', () => {
  Player.togglePause(); Player.togglePause();
  listener.oncurrentplaytime(9000);
  assert.equal(shown(), false);
});
test('torna per l\'episodio dopo e riaprendo lo stesso film', () => {
  Player.stop(); play(film({ videoId: 'tt1:1:2' }));
  assert.equal(shown(), true);
  Player.stop();
  assert.equal(shown(), false);
  play(film({ videoId: 'tt1:1:2' }));
  assert.equal(shown(), true);
});
test('non torna se a metà si passa a un\'altra sorgente dello stesso film', () => {
  Player.p.switching = true;
  Player.stop(); play(film({ videoId: 'tt1:1:2' }));
  assert.equal(shown(), false);
});
test('se la prima sorgente non parte, l\'avviso arriva con quella dopo', () => {
  Player.stop(); start(film()); Player.p.switching = true;
  Player.stop(); play(film());
  assert.equal(shown(), true);
});
test('traccia in uso diversa da quella Atmos', () => {
  Player.stop(); start(film());
  current = [{ type: 'AUDIO', index: 2 }];
  prepared(); listener.oncurrentplaytime(500);
  assert.equal(text(), '4K · HDR');
  // scelta a mano o dalla lingua: vince su quello che dice il TV
  Player.selectAudio({ index: 1 });
  assert.equal(Player.activeAudio().codec, 'EAC3');
});
test('la traccia scelta nel film prima non vale per quello dopo', () => {
  Player.selectAudio({ index: 2 });
  Player.stop(); play(film({ videoId: 'tt2' }));
  assert.equal(text(), '4K · HDR · Atmos');
});
test('mai sui canali in diretta', () => {
  Player.stop(); play({ url: 'canale', live: true });
  assert.equal(shown(), false);
});

console.log(`✔ Qualità del video: ${n} test superati`);
