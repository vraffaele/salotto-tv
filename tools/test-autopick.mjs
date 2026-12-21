#!/usr/bin/env node
// Test della regola che sceglie la sorgente (src/js/core/autopick.js): i casi che contano,
// con titoli Blender a licenza libera. I file sono script per il browser: girano in un contesto vm.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
const ctx = vm.createContext({
  Store: { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } },
  StreamServer: {
    off: false,
    isOffline() { return this.off; },
    isHttp: (s) => /^https?:/.test(s.url || ''),
    isTorrent: (s) => !!s.infoHash
  }
});
for (const f of ['streamfilter', 'autopick']) vm.runInContext(fs.readFileSync(`src/js/core/${f}.js`, 'utf8'), ctx, { filename: f + '.js' });
const { AutoPick } = ctx;
let n = 0, id = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

const addon = { manifest: { id: 'org.test', name: 'Test' } };
const torrent = (title, hints) => ({ name: 'Test', title, infoHash: String(++id).padStart(40, '0'), behaviorHints: hints });
const http = (title, hints) => ({ name: 'Test', title, url: `https://example.org/${++id}.mp4`, behaviorHints: hints });
const film = { meta: { runtime: '120 min' }, type: 'movie' };
const episode = { meta: { runtime: '45 min' }, video: { id: 'x:1:1' }, type: 'series' };
const pick = (streams, p = film, extra = {}) => {
  const c = Object.assign(AutoPick.context(p, null), extra);
  const b = AutoPick.best(streams.map((s) => ({ s, _f: AutoPick.describe(addon, s) })), c);
  return b && b.s;
};

test('durata: formati diversi', () => {
  assert.equal(AutoPick.minutes('148 min'), 148);
  assert.equal(AutoPick.minutes('2h 28min'), 148);
  assert.equal(AutoPick.minutes('1h'), 60);
  assert.equal(AutoPick.minutes(95), 95);
  assert.equal(AutoPick.minutes(undefined), 0);
});
test('seeder: più modi di scriverli, null se mancano', () => {
  assert.equal(AutoPick.seeds('1080p 👤 87 2 GB'), 87);
  assert.equal(AutoPick.seeds('Seeders: 12'), 12);
  assert.equal(AutoPick.seeds('34 seeds'), 34);
  assert.equal(AutoPick.seeds('Sintel 1080p'), null);
});
test('niente 720p se c\'è un buon 1080p, anche con meno seeder', () => {
  const good = torrent('Sintel 1080p x264 8 GB seeders: 60');
  assert.equal(pick([torrent('Sintel 720p x264 1 GB seeders: 900'), good]), good);
});
test('il 720p vince solo se il 1080p non lo condivide quasi nessuno', () => {
  const small = torrent('Sintel 720p x264 2 GB seeders: 300');
  assert.equal(pick([torrent('Sintel 1080p x264 8 GB seeders: 2'), small]), small);
});
test('4K di peso ragionevole batte il 1080p', () => {
  const uhd = torrent('Tears of Steel 2160p HEVC HDR 18 GB seeders: 80');
  assert.equal(pick([torrent('Tears of Steel 1080p x264 8 GB seeders: 200'), uhd]), uhd);
});
test('4K enorme: meglio il 1080p, tranne con "Massima qualità"', () => {
  const huge = torrent('Tears of Steel 2160p HEVC HDR 40 GB seeders: 80');
  const hd = torrent('Tears of Steel 1080p x264 8 GB seeders: 200');
  assert.equal(pick([huge, hd]), hd);
  assert.equal(pick([huge, hd], film, { profile: 'quality' }), huge);
});
test('4K troppo compresso: meglio un buon 1080p', () => {
  const hd = torrent('Sintel 1080p x264 9 GB seeders: 90');
  assert.equal(pick([torrent('Sintel 2160p HEVC 2 GB seeders: 90'), hd]), hd);
});
test('conta la durata: gli stessi GB pesano di più in un episodio', () => {
  const big = torrent('Pioneer One 2160p HEVC 18 GB seeders: 80');
  const hd = torrent('Pioneer One 1080p x264 3 GB seeders: 80');
  assert.equal(pick([big, hd], film), big);
  assert.equal(pick([big, hd], episode), hd);
});
test('videoSize dell\'addon vale più della dimensione scritta nel testo', () => {
  const f = AutoPick.describe(addon, torrent('Pioneer One S01 1080p 30 GB', { videoSize: 3 * 1024 ** 3 }));
  assert.equal(Math.round(f.size), 3072);
});
test('a parità di qualità vince il link diretto', () => {
  const direct = http('Sintel 1080p x264 8 GB');
  assert.equal(pick([torrent('Sintel 1080p x264 8 GB seeders: 500'), direct]), direct);
});
test('PC spento: solo link diretti', () => {
  const direct = http('Sintel 720p');
  assert.equal(pick([torrent('Sintel 1080p 8 GB seeders: 500'), direct], film, { pcOff: true }), direct);
  assert.equal(pick([torrent('Sintel 1080p 8 GB seeders: 500')], film, { pcOff: true }), null);
});
test('mai da sole: AV1, solo DTS, solo Dolby Vision, H.264 a 10 bit, riprese in sala, header speciali, 0 seeder', () => {
  assert.equal(pick([
    http('Sintel 2160p AV1'), http('Sintel 1080p DTS'), http('Sintel 2160p DV HEVC'), http('Sintel 1080p x264 10bit'),
    http('Sintel 1080p HDCAM'), http('Sintel 1080p', { proxyHeaders: { request: {} } }), torrent('Sintel 1080p seeders: 0'),
    { name: 'Test', title: 'Sintel', ytId: 'x' }
  ]), null);
});
test('lingua preferita: 1080p in italiano batte il 4K in inglese, ma il 720p no', () => {
  const ita = http('Sintel 1080p ITA 8 GB'), uhd = http('Sintel 2160p HEVC 18 GB');
  assert.equal(pick([uhd, ita]), ita);
  assert.equal(pick([uhd, http('Sintel 720p ITA 3 GB')]), uhd);
  store.lang = 'eng';
  assert.equal(pick([uhd, ita]), uhd);
  delete store.lang;
});
test('quello scelto a mano resta anche per l\'episodio dopo', () => {
  const mine = torrent('Pioneer One S01E02 720p seeders: 90', { bingeGroup: 'g720' });
  const hd = torrent('Pioneer One S01E02 1080p 2.5 GB seeders: 90', { bingeGroup: 'g1080' });
  const last = { addon: 'org.test', name: 'Test', binge: 'g720' };
  assert.equal(pick([hd, mine], episode, { last: { ...last, manual: true } }), mine);
  assert.equal(pick([hd, mine], episode, { last }), hd);
});
test('"più leggera": rispetta il limite e scarta chi non dichiara il peso', () => {
  const light = torrent('Sintel 1080p HEVC 4 GB seeders: 60');
  assert.equal(pick([torrent('Sintel 2160p HEVC 18 GB seeders: 80'), torrent('Sintel 2160p HEVC seeders: 80'), light], film, { maxMbps: 12 }), light);
});
test('in gara insieme: al massimo tre, senza doppioni e senza 720p se c\'è un buon 1080p', () => {
  const a = torrent('Sintel 2160p HEVC 18 GB seeders: 80'), b = torrent('Sintel 1080p 8 GB seeders: 90'), d = torrent('Sintel 1080p 9 GB seeders: 60');
  const same = { ...b, fileIdx: 3 }, small = torrent('Sintel 720p 1 GB seeders: 900'), e = torrent('Sintel 1080p 10 GB seeders: 55');
  const list = [small, same, b, d, e, a].map((s) => ({ s, _f: AutoPick.describe(addon, s) }));
  const c = AutoPick.context(film, null);
  assert.deepEqual([...AutoPick.top(list, c, null, 3)].map((x) => x.s), [a, same, d]);
  assert.deepEqual([...AutoPick.top([list[0], list[2]], c, null, 3)].map((x) => x.s), [b]);
});
test('spiegazione leggibile', () => {
  const f = AutoPick.describe(addon, torrent('Sintel 1080p ITA 8 GB seeders: 60'));
  assert.equal(AutoPick.why(f, AutoPick.context(film, null)).join(' · '), 'in italiano · 10 Mbit/s: peso giusto per il Wi-Fi · 60 persone la condividono');
});
console.log(`✔ ${n} test della scelta automatica`);
