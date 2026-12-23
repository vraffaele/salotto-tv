#!/usr/bin/env node
// Test dei parser della TV in diretta (M3U e XMLTV) di src/js/core/livetv.js.
// Il file è uno script per il browser: lo carichiamo in un contesto vm con il minimo indispensabile.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ctx = vm.createContext({ Date, Math, JSON, RegExp, String, parseInt, isNaN, Promise });
const mem = {};
ctx.Store = {
  get: (k, d) => (k in mem ? JSON.parse(mem[k]) : d),
  set: (k, v) => { mem[k] = JSON.stringify(v); },
  del: (k) => { delete mem[k]; }
};
vm.runInContext(fs.readFileSync('src/js/core/livetv.js', 'utf8'), ctx, { filename: 'livetv.js' });
vm.runInContext(fs.readFileSync('src/js/core/phonelink.js', 'utf8'), ctx, { filename: 'phonelink.js' });
const run = (code) => vm.runInContext(code, ctx);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const testAsync = async (name, fn) => { await fn(); n++; console.log('  ✔ ' + name); };

test('M3U: attributi, nomi puliti, numeri e sorgenti di riserva', () => {
  ctx.TXT = [
    '#EXTM3U x-tvg-url="https://example.org/guide.xml"',
    '#EXTINF:-1 tvg-id="Rai1.it" tvg-chno="1" tvg-logo="https://l/rai1.png" group-title="Italy",Rai 1',
    'https://a.example/rai1.m3u8',
    '#EXTINF:-1 tvg-id="Rai1.it" tvg-chno="1" tvg-logo="https://l/rai1.png" group-title="Italy",Rai 1 Ⓖ',
    'https://b.example/rai1.m3u8',
    '#EXTINF:-1 tvg-id="X.it" group-title="News;Italy",Canale, con virgola (720p) [Geo-blocked]',
    '#EXTVLCOPT:http-user-agent=Test/1.0',
    'https://c.example/x.m3u8',
    '#EXTINF:-1 tvg-id="Y.it" tvg-chno="1",Doppione numero',
    'https://d.example/y.m3u8',
    '#EXTINF:-1,Senza url',
    '#EXTINF:-1 tvg-chno="7",La7',
    'rtmp://non-supportato',
    ''
  ].join('\r\n');
  const r = run('parseM3U(TXT)');
  assert.equal(r.epgUrl, 'https://example.org/guide.xml');
  assert.equal(r.channels.length, 3);
  const [rai, x, y] = r.channels;
  assert.equal(rai.name, 'Rai 1');
  assert.equal(rai.chno, 1);
  assert.equal(rai.urls.length, 2, 'il secondo Rai 1 è una riserva');
  assert.equal(x.name, 'Canale, con virgola');
  assert.equal(x.group, 'News');
  assert.equal(x.urls[0].ua, 'Test/1.0');
  assert.deepEqual([x.chno, y.chno].sort(), [2, 3], 'numeri liberi dopo il più alto');
});

test('XMLTV: orari con fuso, filtro canali, alias per nome, entità', () => {
  const now = Date.UTC(2026, 11, 20, 20, 0, 0);
  ctx.NOW = now;
  run(`var want = { 'rai1.it': 'c1', _names: { la7: { id: 'c7' } } };
       var rd = new XmltvReader(want, NOW - 3600000, NOW + 86400000);`);
  const xml = `<?xml version="1.0"?><tv>
<channel id="Rai1.it"><display-name>Rai 1</display-name></channel>
<channel id="LA7.HD.it"><display-name lang="it">La7 HD</display-name></channel>
<channel id="Altro.it"><display-name>Altro</display-name></channel>
<programme start="20261220203000 +0100" stop="20261220220000 +0100" channel="Rai1.it">
  <title lang="en">Night</title><title lang="it">Notte &amp; giorno</title>
  <desc lang="it">Una &quot;storia&quot; &#232; qui</desc><icon src="https://i/x.jpg" />
</programme>
<programme start="20261220220000 +0100" stop="20261220230000 +0100" channel="Rai1.it"><title>Tg1</title></programme>
<programme start="20261220200000 +0000" stop="20261220210000 +0000" channel="LA7.HD.it"><title><![CDATA[Otto e mezzo]]></title></programme>
<programme start="20261220200000 +0000" stop="20261220210000 +0000" channel="Altro.it"><title>No</title></programme>
<programme start="20261201200000 +0000" stop="20261201210000 +0000" channel="Rai1.it"><title>Vecchio</title></programme>
</tv>`;
  // a pezzi piccoli, per provare i tag spezzati tra un pezzo e l'altro
  ctx.PARTS = xml.match(/[\s\S]{1,7}/g);
  run('PARTS.forEach(function (p) { rd.push(p); })');
  const progs = run('rd.progs');
  assert.deepEqual(Object.keys(progs).sort(), ['c1', 'c7']);
  assert.equal(progs.c1.length, 2);
  assert.equal(progs.c1[0].t, 'Notte & giorno');
  assert.equal(progs.c1[0].d, 'Una "storia" è qui');
  assert.equal(progs.c1[0].i, 'https://i/x.jpg');
  assert.equal(progs.c1[0].s, Date.UTC(2026, 11, 20, 19, 30), 'ora con fuso +0100');
  assert.equal(progs.c7[0].t, 'Otto e mezzo');
});

test('LiveTV.nowNext e numeri', () => {
  const t = Date.UTC(2026, 11, 20, 20, 0, 0);
  ctx.T = t;
  run(`LiveTV.setChannels([{ name: 'A', chno: 1, urls: [] }, { name: 'B', chno: 5, urls: [] }]);
       LiveTV.epg = { c1: [{ s: T - 600000, e: T + 600000, t: 'Ora' }, { s: T + 600000, e: T + 1200000, t: 'Dopo' }] };`);
  const nn = run('LiveTV.nowNext(LiveTV.byNumber(1), T)');
  assert.equal(nn.now.t, 'Ora');
  assert.equal(nn.next.t, 'Dopo');
  assert.equal(run('LiveTV.nowNext(LiveTV.byNumber(5), T)'), null);
  assert.equal(run('LiveTV.step(LiveTV.byNumber(5), 1).name'), 'A', 'lo zapping gira in tondo');
  assert.equal(run('LiveTV.step(LiveTV.byNumber(1), -1).name'), 'B');
});

test('nessuna lista inclusa; chi usava quelle vecchie se le ritrova', () => {
  for (const k of Object.keys(mem)) delete mem[k];
  run('LiveTV.migrate()');
  assert.equal(run('LiveTV.configured()'), false, 'senza playlist la TV è vuota');
  assert.equal(run('LiveTV.epgUrl()'), '');
  for (const k of Object.keys(mem)) delete mem[k];
  ctx.Store.set('tv.cache', { url: 'https://x/lista.m3u8', at: 1, list: [] });
  ctx.Store.set('tv.epgCache', { url: 'https://x/guida.xml.gz', at: 1, progs: {} });
  run('LiveTV.migrate()');
  assert.equal(run('LiveTV.playlistUrl()'), 'https://x/lista.m3u8');
  assert.equal(run('LiveTV.epgUrl()'), 'https://x/guida.xml.gz');
  run('LiveTV.migrate()');
  assert.equal(run('LiveTV.playlistUrl()'), 'https://x/lista.m3u8', 'una volta sola');
});

test('guida indicata dalla playlist (x-tvg-url) se non ne scegli una', () => {
  for (const k of Object.keys(mem)) delete mem[k];
  ctx.Store.set('tv.playlist', 'https://x/a.m3u');
  ctx.Store.set('tv.cache', { url: 'https://x/a.m3u', at: 1, list: [], epg: 'https://x/g.xml' });
  assert.equal(run('LiveTV.epgUrl()'), 'https://x/g.xml');
  ctx.Store.set('tv.cache', { url: 'https://x/a.m3u', at: 1, list: [], epg: 'https://x/1.xml,https://x/2.xml' });
  assert.equal(run('LiveTV.epgUrl()'), '', 'più guide insieme: nessuna');
  ctx.Store.set('tv.epg', 'https://y/mia.xml.gz');
  assert.equal(run('LiveTV.epgUrl()'), 'https://y/mia.xml.gz', 'quella scelta vince');
});

test('indirizzi mandati dal telefono', () => {
  const s = (t) => JSON.parse(run('JSON.stringify(splitTvLinks(' + JSON.stringify(t) + '))'));
  assert.deepEqual(s('https://a.b/lista.m3u8'), { playlist: 'https://a.b/lista.m3u8', epg: '' });
  assert.deepEqual(s('ecco: https://a.b/x.m3u https://c.d/guide.xml.gz.'), { playlist: 'https://a.b/x.m3u', epg: 'https://c.d/guide.xml.gz' });
  assert.deepEqual(s('https://c.d/epg?id=1'), { playlist: '', epg: 'https://c.d/epg?id=1' });
  assert.deepEqual(s('ciao'), { playlist: '', epg: '' });
});

/* Prepara LiveTV con una playlist e la rete finta: NET.reply decide l'esito di ogni download. */
const M3U = (name) => `#EXTM3U\n#EXTINF:-1 tvg-chno="1",${name}\nhttps://x/1.m3u8`;
const OLD = [{ id: '', name: 'Vecchio', logo: '', group: '', chno: 1, urls: [{ url: 'https://x/0.m3u8', ua: '' }] }];
const net = { calls: 0, reply: null };
ctx.fetchText = () => { net.calls++; return net.reply(); };
ctx.Log = { info() {}, error() {} };
const fail = () => Promise.reject(new Error('rete assente'));
const names = () => run('LiveTV.channels.map(function (c) { return c.name; }).join()');
const setup = (cacheAge) => {
  for (const k of Object.keys(mem)) delete mem[k];
  run("LiveTV.setSources('https://x/a.m3u', '')");
  if (cacheAge !== undefined) ctx.Store.set('tv.cache', { url: 'https://x/a.m3u', at: Date.now() - cacheAge, list: OLD, epg: '' });
  net.calls = 0;
};
const HOUR = 3600000;

await testAsync('aggiornamento manuale fallito: errore vero, canali vecchi ancora usabili, si può riprovare', async () => {
  for (const opened of [true, false]) {   // sezione TV già aperta, oppure solo la copia salvata
    setup(HOUR);
    if (opened) await run('LiveTV.load()');
    net.reply = fail;
    await assert.rejects(run('LiveTV.load(true)'), /rete assente/);
    net.reply = () => Promise.resolve('non è una playlist');
    await assert.rejects(run('LiveTV.load(true)'), /non contiene canali/);
    assert.equal(run('LiveTV.loaded'), true);
    await run('LiveTV.load()');
    assert.equal(names(), 'Vecchio');
    net.reply = () => Promise.resolve(M3U('Nuovo'));
    await run('LiveTV.load(true)');
    assert.equal(names(), 'Nuovo');
  }
});

await testAsync('aggiornamento manuale: aspetta il download, intanto la sezione TV si apre', async () => {
  setup(HOUR);
  await run('LiveTV.load()');
  let answer, done = false;
  net.reply = () => new Promise((ok) => { answer = ok; });
  const p = run('LiveTV.load(true)').then(() => { done = true; });
  await run('LiveTV.load()');
  assert.equal(done, false, 'nessun successo prima della risposta');
  assert.equal(names(), 'Vecchio');
  answer(M3U('Nuovo'));
  await p;
  assert.equal(names(), 'Nuovo');
});

await testAsync('senza force: copia salvata subito, rete solo in sottofondo e solo se è vecchia', async () => {
  net.reply = fail;
  setup(HOUR);
  await run('LiveTV.load()');
  assert.equal(net.calls, 0);
  setup(13 * HOUR);
  await run('LiveTV.load()');
  assert.equal(net.calls, 1);
  assert.equal(names(), 'Vecchio');
});

await testAsync('playlist nuova che non si scarica (apply): errore, poi si può riprovare', async () => {
  setup();
  net.reply = fail;
  await assert.rejects(run('LiveTV.load(true)'), /rete assente/);
  assert.equal(run('LiveTV.loaded'), false);
  assert.equal(run('LiveTV.loading'), null);
  net.reply = () => Promise.resolve(M3U('Nuovo'));
  await run('LiveTV.load()');
  assert.equal(names(), 'Nuovo');
});

console.log(`✔ ${n} test della TV in diretta superati`);
