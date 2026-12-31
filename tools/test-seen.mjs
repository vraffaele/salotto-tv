#!/usr/bin/env node
// Test dei visti (src/js/core/seen.js, progress.js) e di quello che arriva a Refract, con un server finto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {}, vault = {};
let calls, toasts, answer;
const ctx = vm.createContext({
  Store: {
    get: (k, d) => (k in store ? JSON.parse(store[k]) : d),
    set: (k, v) => { store[k] = JSON.stringify(v); },
    del: (k) => { delete store[k]; }
  },
  Vault: {
    get: async (k) => (k in vault ? JSON.parse(vault[k]) : undefined),
    set: async (k, v) => { vault[k] = JSON.stringify(v); },
    del: async (k) => { delete vault[k]; }
  },
  Log: { info() {}, error() {} }, toast: (m) => toasts.push(m), withTimeout: (p) => p,
  setTimeout: (fn, ms) => { ctx.waits.push(ms); return setTimeout(fn, 0); }, waits: [],
  fetch: async (url, o) => {
    const path = url.replace('https://getrefract.app/v1', '');
    calls.push(o.method + ' ' + path);
    const form = path.endsWith('/oauth2/token');
    const r = answer(o.method, path, o.body && (form ? Object.fromEntries(new URLSearchParams(o.body)) : JSON.parse(o.body)), o.headers) || { status: 204 };
    return { status: r.status, ok: r.status < 400, headers: { get: () => r.retry || null }, json: async () => r.body || {} };
  }
});
for (const f of ['core/util', 'core/people', 'core/library', 'core/progress', 'core/seen', 'core/refract', 'core/media', 'core/providers', 'core/tonight', 'screens/common']) {
  const own = { toast: ctx.toast };
  vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
  Object.assign(ctx, own);
}
const { Seen, Progress, Refract, Tonight } = ctx;

const HOUR = 3600e3, now = Date.now();
const day = (n) => new Date(now + n * 24 * HOUR).toISOString();
/* serie con stagioni di `n` episodi; future: quanti in fondo non sono ancora usciti */
function series(seasons, future = 0, specials = 0) {
  const videos = [];
  seasons.forEach((n, s) => { for (let e = 1; e <= n; e++) videos.push({ id: `tt1:${s + 1}:${e}`, season: s + 1, episode: e, released: day(-30) }); });
  videos.slice(videos.length - future).forEach((v) => { if (future) v.released = day(7); });
  for (let e = 1; e <= specials; e++) videos.push({ id: `tt1:0:${e}`, season: 0, episode: e, released: day(-30) });
  return { id: 'tt1', type: 'series', name: 'Serie', videos };
}
const vid = (m, id) => m.videos.find((v) => v.id === 'tt1:' + id);
const idsOf = (l) => [...l].map((v) => v.id);
/* progresso salvato `ago` ore fa */
function progress(id, o = {}) {
  const all = JSON.parse(store.progress || '{}'), metaId = o.metaId || id.split(':')[0];
  all[id] = { metaId, videoId: id, type: 'series', isSeries: true, label: id, time: 2000, duration: 2000, finished: true, updated: now - (o.ago || 1) * HOUR, ...o };
  store.progress = JSON.stringify(all);
}
const film = (o) => progress('tt9', { type: 'movie', isSeries: false, ...o });
const next = (m) => { const n = Seen.next(m); return n.video.id.slice(4) + (n.startAt ? '@' + n.startAt : '') + ' ' + n.state; };
function reset() {
  for (const k in store) delete store[k];
  for (const k in vault) delete vault[k];
  Refract.refreshing = null; Refract.cache = {};
  calls = []; toasts = []; ctx.waits.length = 0; Refract.flushing = null; Refract.pulling = null; Refract.pulled = 0;
  answer = (method, path) => {
    const m = path.match(/season=(\d+)&number=(\d+)/);
    if (m) return { status: 200, body: { data: [{ show: { ids: { refract: 'R1' } }, episode: { season: +m[1], number: +m[2] } }] } };
    return { status: method === 'PUT' ? 201 : 204 };
  };
}
const connect = () => { store['refract.tokens'] = JSON.stringify({ access: 'x', refresh: 'y', exp: now + HOUR }); };
const settled = async () => { do await new Promise((r) => setTimeout(r, 5)); while (Refract.flushing); };
const writes = () => calls.filter((c) => !c.startsWith('GET') && c.includes('/history/'));

let n = 0;
const test = async (name, fn) => { reset(); await fn(); n++; console.log('  ✔ ' + name); };

await test('le spunte già presenti in Progress passano nell\'elenco, con la loro data', () => {
  progress('tt1:1:1', { ago: 100 }); progress('tt1:1:2', { finished: false, time: 500 }); film();
  const before = store.progress;
  Seen.migrate();
  assert.equal(Seen.dateOf('tt1', 'tt1:1:1'), Math.floor((now - 100 * HOUR) / 1000));
  assert.equal(Seen.has('tt1', 'tt1:1:2'), false);
  assert.equal(Seen.has('tt9', 'tt9'), true);
  assert.equal(store.progress, before);
  assert.deepEqual(Object.keys(JSON.parse(store.seen)), ['p1']);
});
await test('segnare 1000 episodi non tocca i progressi e resta compatto', () => {
  for (let i = 0; i < 400; i++) progress(`tt${100 + i}:1:1`, { finished: false, time: 500 });
  const before = store.progress, m = series([500, 500]);
  assert.equal(Seen.mark('tt1', idsOf(m.videos), true).length, 1000);
  assert.equal(store.progress, before);
  assert.ok(store.seen.length < 25000, store.seen.length + ' byte');
});
await test('una spunta non sparisce quando Progress supera le 400 voci', () => {
  progress('tt1:1:1', { ago: 9999 });
  for (let i = 0; i < 400; i++) progress(`tt${100 + i}:1:1`, { finished: false });
  Progress.save({ metaId: 'tt9', videoId: 'tt9', time: 20, duration: 2000, finished: false });
  assert.equal(Progress.get('tt1:1:1'), null);
  assert.equal(Seen.has('tt1', 'tt1:1:1'), true);
});
await test('finire un video lo segna; rivederlo non cambia la data', () => {
  Progress.save({ metaId: 'tt9', videoId: 'tt9', time: 99, duration: 100, finished: true });
  assert.equal(Seen.has('tt9', 'tt9'), true);
  const s = JSON.parse(store.seen); s.p1.tt9[''] = 123; store.seen = JSON.stringify(s);
  Progress.save({ metaId: 'tt9', videoId: 'tt9', time: 99, duration: 100, finished: true });
  assert.equal(Seen.dateOf('tt9', 'tt9'), 123);
});
await test('film: segnato esce da "Continua", tolto torna al punto di prima', () => {
  film({ finished: false, time: 500 });
  Seen.mark('tt9', ['tt9'], true);
  assert.equal(Progress.continueList().length, 0);
  Seen.mark('tt9', ['tt9'], false);
  assert.equal(Progress.continueList()[0].time, 500);
  film(); Seen.mark('tt9', ['tt9'], true); Seen.mark('tt9', ['tt9'], false);
  assert.equal(Progress.get('tt9'), null);
});
await test('segnare un vecchio episodio non riporta la serie in cima', () => {
  progress('tt1:1:1', { ago: 50, finished: false, time: 500 }); progress('tt2:1:1', { ago: 1 });
  Seen.mark('tt1', ['tt1:1:1', 'tt1:1:2'], true);
  Progress.setNext('tt1', 'S01E03', 'next');
  assert.deepEqual([...Progress.continueList()].map((e) => e.metaId), ['tt2', 'tt1']);
  assert.equal(Progress.continueList()[1].next.label, 'S01E03');
  assert.equal(Progress.get('tt1:1:1').updated, now - 50 * HOUR);
});
await test('"fino a questo" e "tutta la stagione" lasciano fuori speciali ed episodi futuri', () => {
  const m = series([3, 3], 1, 2);
  assert.deepEqual(idsOf(Seen.upTo(m, vid(m, '2:1'))), ['tt1:1:1', 'tt1:1:2', 'tt1:1:3', 'tt1:2:1']);
  assert.deepEqual(idsOf(Seen.upTo(m, vid(m, '0:2'))), ['tt1:0:1', 'tt1:0:2']);
  assert.deepEqual(idsOf(Seen.season(m, 2)), ['tt1:2:1', 'tt1:2:2']);
});
await test('Guarda: senza progressi riparte dopo il più avanti segnato', () => {
  const m = series([3, 3], 0, 1);
  assert.equal(next(m), '1:1 next');
  Seen.mark('tt1', idsOf(Seen.upTo(m, vid(m, '2:1'))), true);
  assert.equal(next(m), '2:2 next');
  Seen.mark('tt1', idsOf(Seen.upTo(m, vid(m, '2:1'))), false);
  assert.equal(next(m), '1:1 next');
});
await test('Guarda: dopo l\'ultimo guardato salta quelli segnati, e un vecchio episodio non fa tornare indietro', () => {
  const m = series([3, 3]);
  progress('tt1:1:3');
  assert.equal(next(m), '2:1 next');
  Seen.mark('tt1', ['tt1:1:1'], true);
  assert.equal(next(m), '2:1 next');
  Seen.mark('tt1', ['tt1:2:1', 'tt1:2:2'], true);
  assert.equal(next(m), '2:3 next');
});
await test('Guarda: togliendo la spunta si riparte da lì; un episodio a metà si riprende', () => {
  const m = series([3, 3]);
  Seen.mark('tt1', ['tt1:1:1', 'tt1:1:2', 'tt1:1:3', 'tt1:2:1'], true);
  progress('tt1:2:2'); Seen.mark('tt1', ['tt1:2:2'], true);
  Seen.mark('tt1', ['tt1:2:2'], false);
  assert.equal(next(m), '2:2 next');
  Seen.mark('tt1', ['tt1:2:1'], false);
  assert.equal(next(m), '2:1 next');
  progress('tt1:2:1', { finished: false, time: 700, ago: 0.5 });
  assert.equal(next(m), '2:1@700 next');
});
await test('Guarda: in pari, finita, e riguardando una serie', () => {
  const m = series([3, 3], 1);
  progress('tt1:1:1', { ago: 1000 });
  Seen.mark('tt1', ['tt1:1:2', 'tt1:1:3', 'tt1:2:1', 'tt1:2:2'], true);
  assert.equal(next(m), '1:1 wait');
  const done = series([3, 2]);
  assert.equal(next(done), '1:1 done');
  Progress.setNext('tt1', '', 'done');
  assert.equal(Progress.continueList().length, 0);
  // tutte viste mesi fa; ieri si è rivisto S1E1
  const s = JSON.parse(store.seen); for (const k in s.p1.tt1) s.p1.tt1[k] -= 90 * 86400; store.seen = JSON.stringify(s);
  progress('tt1:1:1', { ago: 24 });
  assert.equal(next(done), '1:2 next');
});
await test('"Stasera cosa guardo?" esclude anche i titoli segnati a mano', () => {
  progress('tt5:1:1'); Seen.mark('tt9', ['tt9'], true);
  assert.deepEqual(Object.keys(Tonight.watched()).sort(), ['tt5', 'tt9']);
});
await test('Refract: episodi mandati uno alla volta, messi e tolti, sotto il limite di richieste', async () => {
  connect();
  const m = series([3]);
  Refract.sync(m, m.videos, true); await settled();
  assert.deepEqual(writes(), [1, 2, 3].map((e) => `PUT /history/episodes/R1/1/${e}`));
  assert.deepEqual([...ctx.waits], [Refract.PACE, Refract.PACE]);
  calls = [];
  Refract.sync(m, [m.videos[1]], false); await settled();
  assert.deepEqual(writes(), ['DELETE /history/episodes/R1/1/2']);
  assert.equal(Object.keys(Refract.queue()).length, 0);
});
await test('Refract: per i film non parte nessuna chiamata, né segnando né togliendo', async () => {
  connect();
  // la schermata vera, col minimo indispensabile intorno
  const el = () => ({ children: [], innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null, querySelector: () => null, appendChild(c) { this.children.push(c); } });
  const els = {}, buttons = {};
  Object.assign(ctx, {
    $: (id) => (els[id] = els[id] || el()), Screens: { register: (name, o) => { o.el = el(); ctx.detail = o; }, top: () => null },
    Nav: { focus() {}, first() {} }, AutoPick: { enabled: () => false }, progressBar: el,
    Trailer: { idsOf: () => [] }, Addons: {}, makeButton: (label, fn) => { buttons[label] = fn; return el(); }, clearTimeout() {}
  });
  vm.runInContext(fs.readFileSync('src/js/screens/detail.js', 'utf8'), ctx, { filename: 'detail' });
  const meta = { id: 'tt9', type: 'movie', name: 'Film' };
  ctx.detail.meta = meta;
  ctx.detail.renderActions(meta);
  buttons['Segna come visto'](); await settled();
  assert.equal(Seen.has('tt9', 'tt9'), true);
  buttons['Segna come non visto'](); await settled();
  assert.equal(Seen.has('tt9', 'tt9'), false);
  // e nemmeno passando il film direttamente a Refract
  Refract.sync(meta, [{ id: 'tt9', season: 1, episode: 1 }], true);
  Refract.markWatched({ meta, type: 'movie', video: null });
  Refract.report({ meta, type: 'movie', video: null }, 500, 1000, 'paused');
  await assert.rejects(Refract.resolve({ meta, type: 'movie' }));
  await settled();
  assert.deepEqual(calls, []);
  assert.equal(store['refract.queue'], undefined);
});
await test('Refract non risponde: la spunta resta, l\'utente è avvisato e si riprova al prossimo avvio', async () => {
  connect();
  const m = series([2]), good = answer;
  answer = () => { throw new Error('rete assente'); };
  Seen.mark('tt1', idsOf(m.videos), true);
  Refract.sync(m, m.videos, true); await settled();
  assert.equal(Seen.has('tt1', 'tt1:1:1'), true);
  assert.equal(toasts.length, 1); assert.match(toasts[0], /non risponde/);
  assert.equal(calls.length, 1);   // niente seconda ricerca con un'altra numerazione
  answer = good; calls = [];
  Refract.flush(true); await settled();
  assert.equal(writes().length, 2);
});
await test('Refract: un episodio sconosciuto non blocca gli altri; col 429 si aspetta', async () => {
  connect();
  const m = series([3]), good = answer;
  let busy = 1;
  answer = (method, path, body) => {
    if (/number=1(&|$)/.test(path)) return { status: 404 };
    if (method === 'PUT' && busy-- > 0) return { status: 429, retry: '17' };
    return good(method, path, body);
  };
  Refract.sync(m, m.videos, true); await settled();
  assert.deepEqual(writes(), ['PUT /history/episodes/R1/1/2', 'PUT /history/episodes/R1/1/2', 'PUT /history/episodes/R1/1/3']);
  assert.ok(ctx.waits.includes(17000));
  assert.match(toasts[0], /Un episodio non è stato segnato/);
});
await test('Refract scollegato: nessuna chiamata; scollegando si svuota la coda', async () => {
  const m = series([1]);
  Refract.sync(m, m.videos, true); await settled();
  assert.deepEqual(calls, []);
  store['refract.queue'] = '{"tt1:1:1":{"on":true,"at":1}}';
  Refract.logout();
  assert.equal(Object.keys(Refract.queue()).length, 0);
});
/* Refract con questi episodi già visti ("s:e" in numerazione TMDB); map: da Cinemeta a TMDB */
function remote(eps, { ids = { refract: 'R1', imdb: 'tt1', tmdb: 7 }, map = (s, e) => [s, e], changes = [] } = {}) {
  const good = answer, watch = (k) => ({ show: { ids }, episode: { season: +k.split(':')[0], number: +k.split(':')[1] }, watched_at: { local: '2026-12-27T21:40:00.000000+01:00' } });
  answer = (method, path) => {
    if (path === '/changes/head') return { status: 200, body: { cursor: 'c0' } };
    if (path.startsWith('/history/episodes?')) {
      const second = path.includes('cursor=p2');
      return { status: 200, body: { data: eps.slice(second ? 2 : 0, second ? undefined : 2).map(watch), has_more: !second && eps.length > 2, next_cursor: second ? null : 'p2' } };
    }
    if (path.startsWith('/changes?')) return { status: 200, body: { data: path.endsWith('=c0') ? [] : changes, has_more: false, next_cursor: 'c1' } };
    const m = path.match(/season=(\d+)&number=(\d+)/);
    if (!m) return good(method, path);
    const r = map(+m[1], +m[2], path);
    return { status: 200, body: { data: r ? [{ show: { ids }, episode: { season: r[0], number: r[1] } }] : [] } };
  };
}
const seenIds = () => Object.keys((JSON.parse(store.seen || '{}').p1 || {}).tt1 || {});
await test('da Refract: gli episodi già visti prendono la spunta, con la loro data; poi si leggono solo i cambiamenti', async () => {
  connect(); remote(['1:1', '1:2', '1:3', '0:1'], { changes: [
    { type: 'episode_watch', action: 'upsert', show: { refract: 'R1', imdb: 'tt1', tmdb: 7 }, episode: { season: 2, number: 1 }, item: { watched_at: null } },
    { type: 'movie_play', action: 'upsert', item: {} }
  ] });
  const m = series([3, 3], 0, 1);
  assert.equal(await Refract.importSeen(m), 3);
  assert.deepEqual(seenIds(), ['1:1', '1:2', '1:3']);
  assert.equal(Seen.dateOf('tt1', 'tt1:1:1'), Date.parse('2026-12-27T20:40:00Z') / 1000);
  assert.equal(next(m), '2:1 next');
  assert.deepEqual(writes(), []);
  assert.ok(!calls.some((c) => /movie/.test(c)));
  calls = []; Refract.pulled = 0;
  assert.equal(await Refract.importSeen(m), 1);
  assert.ok(Seen.has('tt1', 'tt1:2:1'));
  assert.ok(!calls.some((c) => c.includes('/history/')));
});
await test('da Refract: serie nuova senza id IMDb, trovata con quello TMDB; vale anche per l\'invio', async () => {
  connect(); remote(['1:1'], { ids: { refract: 'R1', imdb: null, tmdb: 7 }, map: (s, e, path) => (path.includes('/tmdb/7') ? [s, e] : null) });
  const m = { ...series([2]), moviedb_id: 7 };
  assert.equal(await Refract.importSeen(m), 1);
  Refract.sync(m, [vid(m, '1:2')], true); await settled();
  assert.deepEqual(writes(), ['PUT /history/episodes/R1/1/2']);
});
await test('da Refract: stagioni numerate in un altro modo finiscono sugli episodi giusti', async () => {
  connect(); remote(['1:3', '1:4', '1:5'], { map: (s, e) => [1, (s - 1) * 3 + e] });
  assert.equal(await Refract.importSeen(series([3, 3])), 3);
  assert.deepEqual(seenIds(), ['1:3', '2:1', '2:2']);
});
await test('da Refract: una spunta tolta sul TV non torna, nemmeno prima dell\'invio', async () => {
  connect(); remote(['1:1', '1:2']);
  const m = series([2]);
  await Refract.importSeen(m);
  Seen.mark('tt1', ['tt1:1:1'], false);
  Refract.sync(m, [m.videos[0]], false);
  assert.equal(await Refract.importSeen(m), 0);
  await settled();
  assert.equal(await Refract.importSeen(m), 0);
  assert.deepEqual(seenIds(), ['1:2']);
});
await test('da Refract: un episodio che si sta rivedendo tiene il punto di ripresa', async () => {
  connect(); remote(['1:1']);
  store.progress = JSON.stringify({ 'tt1:1:1': { metaId: 'tt1', videoId: 'tt1:1:1', isSeries: true, time: 500, duration: 2000, finished: false, updated: Date.parse('2026-12-29') } });
  await Refract.importSeen(series([2]));
  assert.equal(Progress.get('tt1:1:1').finished, false);
});
await test('Refract nega il permesso: lo dice, tiene la coda e mostra il motivo', async () => {
  connect();
  const m = series([1]), good = answer;
  answer = (method, path) => (method === 'PUT' ? { status: 403, body: { code: 'INSUFFICIENT_SCOPE' } } : good(method, path));
  Refract.sync(m, m.videos, true); await settled();
  assert.match(toasts[0], /non permette/);
  assert.match(JSON.parse(store['refract.error']), /INSUFFICIENT_SCOPE/);
  answer = good; Refract.flush(); await settled();
  assert.equal(store['refract.error'], undefined);
  assert.equal(Object.keys(Refract.queue()).length, 0);
});
/* server che, come Refract, a ogni rinnovo annulla il refresh token precedente */
function rotating() {
  let n = 0;
  const srv = { refresh: 'r0', access: 'a0', renewals: 0 };
  answer = (method, path, body, headers) => {
    if (path.endsWith('/oauth2/token')) {
      assert.equal(body.resource, 'https://getrefract.app/v1');
      if (body.refresh_token !== srv.refresh) return { status: 400, body: { error: 'invalid_grant' } };
      n++; srv.renewals++; srv.refresh = 'r' + n; srv.access = 'a' + n;
      return { status: 200, body: { access_token: srv.access, refresh_token: srv.refresh, expires_in: 3600 } };
    }
    return headers.Authorization === 'Bearer ' + srv.access ? { status: 200, body: { data: [] } } : { status: 401 };
  };
  store['refract.tokens'] = JSON.stringify({ access: 'a0', refresh: 'r0', exp: now - 1 });
  return srv;
}
await test('Refract: se il TV perde l\'ultimo rinnovo (app chiusa per aggiornarla) resta collegato', async () => {
  const srv = rotating(), old = store['refract.tokens'];
  await Refract.upNext();
  store['refract.tokens'] = old; Refract.cache = {};   // localStorage non era ancora sul disco
  await Refract.upNext();
  assert.equal(Refract.connected(), true);
  assert.equal(srv.renewals, 1);
  delete store['refract.tokens'];   // perso anche il primo accesso
  await Refract.restore();
  assert.equal(Refract.tokens().refresh, 'r1');
});
await test('Refract: richieste insieme, un solo rinnovo; scollegando sparisce anche la copia', async () => {
  const srv = rotating();
  store['refract.tokens'] = JSON.stringify({ access: 'vecchio', refresh: 'r0', exp: now + HOUR });   // rifiutato: 401
  await Promise.all([Refract.upNext(), Refract.watchlist()]);
  assert.equal(srv.renewals, 1);
  Refract.logout();
  await Refract.restore();
  assert.equal(Refract.connected(), false);
});
await test('Refract: accesso revocato davvero, si scollega e lo dice', async () => {
  rotating().refresh = 'altro';
  await assert.rejects(Refract.upNext());
  assert.equal(Refract.connected(), false);
  assert.match(toasts[0], /scollegato/);
});
console.log(`✔ visti: ${n} test superati`);
