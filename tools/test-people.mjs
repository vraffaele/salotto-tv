#!/usr/bin/env node
// Test delle persone sul divano (src/js/core/people.js): visti per persona, punti di ripresa per gruppo, Refract e Stremio.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const store = {};
let synced;
const ctx = vm.createContext({
  localStorage: {
    getItem: (k) => (k.slice(8) in store ? store[k.slice(8)] : null),
    setItem: (k, v) => { store[k.slice(8)] = v; },
    removeItem: (k) => { delete store[k.slice(8)]; }
  },
  Log: { info() {}, error() {} }, withTimeout: (p) => p, setTimeout, fetch: async () => { throw new Error('rete assente'); }
});
for (const f of ['core/util', 'core/store', 'core/people', 'core/look', 'core/searchhistory', 'core/library', 'core/progress', 'core/seen', 'core/together', 'core/refract', 'core/media', 'core/providers', 'core/tonight', 'screens/common', 'ui/sofaart']) {
  vm.runInContext(fs.readFileSync(`src/js/${f}.js`, 'utf8'), ctx, { filename: f });
}
ctx.toast = () => {};
Object.assign(ctx.Vault, { get: async () => undefined, set: async () => {}, del: async () => {} });
const { Store, SearchHistory, Together, People, Seen, Progress, Library, Refract, Tonight, Look, SofaArt } = ctx;
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

const HOUR = 3600e3, now = Date.now();
const serie = { id: 'tt1', type: 'series', videos: [1, 2, 3, 4].map((e) => ({ id: 'tt1:1:' + e, season: 1, episode: e, released: new Date(now - 9e9).toISOString() })) };
const point = (videoId, o = {}) => {
  const metaId = videoId.split(':')[0], isSeries = metaId !== videoId;
  return { metaId, videoId, isSeries, type: isSeries ? 'series' : 'movie', name: metaId, label: '', time: 500, duration: 2000, finished: false, ...o };
};
const done = (id) => point(id, { time: 2000, finished: true });
const sit = (...ids) => { store.sofa = JSON.stringify(ids); };
const cont = () => Progress.continueList().map((e) => e.videoId + (e.finished ? ' finito' : ''));
const next = () => Seen.next(serie).video.id;
let anna, bea;

let n = 0;
const test = async (name, fn) => {
  for (const k in store) delete store[k];
  Library.data = null; People.guest = false; People.sofa = null; Store.guest = null; Together.agreed = {}; Together.confirmed = {}; synced = [];
  await fn(); n++; console.log('  ✔ ' + name);
};
/* la prima persona e altre due; seduta solo la prima */
const three = () => { anna = People.add('Anna', '#fff').id; bea = People.add('Bea', '#000').id; };

await test('i dati della 0.6.0 restano dove sono e sono della prima persona', () => {
  store.progress = JSON.stringify({ 'tt1:1:1': { ...point('tt1:1:1'), updated: now }, tt9: { ...done('tt9'), updated: now } });
  const before = store.progress;
  Seen.migrate();
  same(People.present(), ['p1']);
  same(cont(), ['tt1:1:1']);
  assert.ok(Seen.has('tt9', 'tt9'));
  three();
  same(cont(), ['tt1:1:1']);
  assert.equal(store.progress, before);
  sit(anna); same(cont(), []); assert.ok(!Seen.has('tt9', 'tt9'));
});
await test('il primo avvio con un\'altra persona seduta non le dà i visti della prima', () => {
  store.progress = JSON.stringify({ tt9: { ...done('tt9'), updated: now } });
  three(); sit(anna); Seen.migrate();
  assert.ok(!Seen.has('tt9', 'tt9')); assert.ok(Seen.has('tt9', 'tt9', ['p1']));
});
await test('il divano non resta vuoto; l\'ordine in cui ci si siede non conta; al massimo 5', () => {
  three();
  assert.equal(People.toggle('p1'), false);
  assert.equal(People.toggle(bea), true); People.toggle(anna);
  const g = People.group();
  People.toggle('p1'); People.toggle('p1');
  assert.equal(People.group(), g);
  People.add('C', '#1'); People.add('D', '#2');
  assert.equal(People.add('E', '#3'), null);
  assert.equal(new Set(People.list().map((p) => p.id)).size, 5);
});
await test('ogni gruppo ha il suo "Continua a guardare"; il visto va a tutti i presenti', () => {
  three();
  Progress.save(point('tt5'));
  sit('p1', anna); same(cont(), []);
  Progress.save(done('tt1:1:1'));
  same(cont(), ['tt1:1:1 finito']);
  sit('p1'); same(cont(), ['tt5']); assert.ok(Seen.has('tt1', 'tt1:1:1'));
  sit(anna); same(cont(), []); assert.ok(Seen.has('tt1', 'tt1:1:1'));
  sit(bea); assert.ok(!Seen.has('tt1', 'tt1:1:1'));
});
await test('insieme si riparte da dove è arrivato chi è più indietro', () => {
  three();
  Seen.mark('tt1', ['tt1:1:1', 'tt1:1:2', 'tt1:1:3'], true);
  sit(anna); Seen.mark('tt1', ['tt1:1:1'], true);
  sit('p1', anna); assert.equal(next(), 'tt1:1:2');
  sit('p1'); assert.equal(next(), 'tt1:1:4');
  // segnando insieme cambia solo chi non l'aveva visto, e la data dell'altro resta
  const s = JSON.parse(store.seen); s.p1.tt1['1:2'] = 5; store.seen = JSON.stringify(s);
  sit('p1', anna);
  same(Seen.mark('tt1', ['tt1:1:1', 'tt1:1:2'], true), ['tt1:1:2']);
  assert.equal(Seen.dateOf('tt1', 'tt1:1:2', ['p1']), 5);
  Seen.mark('tt1', ['tt1:1:2'], false);
  assert.ok(!Seen.has('tt1', 'tt1:1:2', ['p1'])); assert.ok(!Seen.has('tt1', 'tt1:1:2', [anna]));
});
await test('un film lasciato a metà da soli e finito insieme non resta in "Continua a guardare"', () => {
  three();
  Progress.save(point('tt5')); Progress.save(point('tt1:1:2'));
  const all = JSON.parse(store.progress); for (const k in all) all[k].updated -= HOUR; store.progress = JSON.stringify(all);
  sit('p1', anna); Progress.save(done('tt5')); Progress.save(done('tt1:1:1')); Progress.save(done('tt1:1:2'));
  sit('p1'); same(cont(), ['tt1:1:2 finito']);
  assert.equal(next(), 'tt1:1:3');
  // se poi lo si ricomincia, il punto nuovo vale
  const s = JSON.parse(store.seen); s.p1.tt5[''] -= 60; store.seen = JSON.stringify(s);
  Progress.save(point('tt5', { time: 100 })); same(cont(), ['tt5', 'tt1:1:2 finito']);
});
await test('400 voci per gruppo: chi guarda tanto non cancella i punti degli altri', () => {
  three(); Progress.save(point('tt5'));
  sit(anna);
  const all = {}; for (let i = 0; i < 400; i++) all['x' + i] = { ...point('x' + i), updated: i + 1 };
  store['progress.' + anna] = JSON.stringify(all);
  Progress.save(point('tt7'));
  assert.equal(Object.keys(Progress.all()).length, 400); assert.ok(!('x0' in Progress.all()));
  sit('p1'); same(cont(), ['tt5']);
});
await test('togliere una persona cancella i suoi dati e quelli dei suoi gruppi, non gli altri', () => {
  three(); Progress.save(point('tt5')); Seen.mark('tt9', ['tt9'], true);
  for (const g of [[anna], ['p1', anna], ['p1', anna, bea], ['p1', bea]]) { sit(...g); Progress.save(done('tt1:1:1')); }
  sit(anna); Tonight.dismiss({ key: 'movie:1' });
  assert.ok(People.remove(anna));
  same(People.present(), ['p1']);
  same(Object.keys(store).filter((k) => k.includes(anna)), []);
  assert.ok(!store.seen.includes(anna));
  same(cont(), ['tt5']); assert.ok(Seen.has('tt9', 'tt9'));
  sit('p1', bea); same(cont(), ['tt1:1:1 finito']);
  // si può togliere anche la prima, ma non l'ultima
  assert.ok(People.remove('p1')); assert.ok(!('progress' in store));
  assert.equal(People.remove(bea), false);
  same(People.present(), [bea]); same(cont(), []);
});
await test('"Stasera cosa guardo?" esclude quello che ha visto almeno uno dei presenti', () => {
  three();
  Seen.mark('tt9', ['tt9'], true); Tonight.dismiss({ key: 'movie:1' });
  sit(anna); Seen.mark('tt8', ['tt8'], true); Tonight.dismiss({ key: 'movie:2' });
  same(Object.keys(Tonight.watched()), ['tt8']); same(Tonight.dismissed(), ['movie:2']);
  sit('p1', anna);
  same(Object.keys(Tonight.watched()).sort(), ['tt8', 'tt9']); same(Tonight.dismissed().sort(), ['movie:1', 'movie:2']);
  sit(bea); same(Object.keys(Tonight.watched()), []); same(Tonight.dismissed(), []);
});
await test('Stremio: i punti compaiono quando è seduta la persona dell\'account, anche con altri', () => {
  three();
  const entry = (id) => ({ id, type: 'movie', name: id, poster: '', saved: true, seen: false, video: id, offset: 600000, duration: 6000000, updated: now - HOUR });
  store.library = JSON.stringify([entry('tt5')]);
  same(cont(), ['tt5']);
  sit(anna); same(cont(), []); assert.equal(Progress.get('tt5'), null); same(Library.started(), []);
  assert.equal(Library.saved('all').length, 1);   // i titoli salvati li vedono tutti
  sit('p1', anna); same(cont(), ['tt5']);
  Progress.hideMeta('tt5'); same(cont(), []);
  sit('p1'); same(cont(), ['tt5']);   // tolto solo per quel gruppo
  Library.setOwner(anna); same(cont(), []);
  sit(anna); same(cont(), ['tt5']);
  People.remove(anna); assert.equal(People.seated(Library.owner()), false);
});
await test('Refract: si segna solo se è seduta la persona collegata, e i film mai', () => {
  three();
  store['refract.tokens'] = JSON.stringify({ access: 'x', refresh: 'y', exp: now + HOUR });
  Refract.flush = () => synced.push(...Object.keys(Refract.queue()));
  const ep = { meta: serie, type: 'series', video: serie.videos[0] };
  assert.ok(Refract.writable(ep));
  sit(anna); assert.ok(!Refract.writable(ep)); Refract.sync(serie, [serie.videos[0]], true); same(synced, []);
  sit('p1', anna); assert.ok(Refract.writable(ep)); Refract.sync(serie, [serie.videos[0]], true); same(synced, ['tt1:1:1']);
  assert.ok(!Refract.writable({ meta: { id: 'tt9' }, type: 'movie' }));
  Refract.setPerson(anna); sit('p1'); assert.ok(!Refract.writable(ep));
  People.remove(anna); assert.ok(!Refract.writable(ep));
});
await test('Refract: collegandolo con più persone non è di nessuno finché non si sceglie', async () => {
  Refract.post = async () => ({ status: 200, body: { access_token: 'a', refresh_token: 'b', expires_in: 3600 } });
  await Refract.devicePoll('x');
  assert.equal(Refract.person(), 'p1'); assert.ok(Refract.active());
  three(); await Refract.devicePoll('x');
  assert.equal(Refract.active(), false);
  Refract.setPerson('p1'); assert.ok(Refract.active());
});
await test('i visti presi da Refract vanno solo alla persona collegata', () => {
  three(); sit('p1', anna);
  assert.equal(Seen.add('p1', 'tt1', { 'tt1:1:1': 100 }), 1);
  assert.ok(Seen.has('tt1', 'tt1:1:1', ['p1'])); assert.ok(!Seen.has('tt1', 'tt1:1:1'));
});
/* quello che c'è davvero sul TV */
const disk = () => JSON.stringify(store);
await test('ospite: finché c\'è si riprende e si segna, ma sul TV non resta nulla', () => {
  three(); Progress.save(point('tt5')); Seen.mark('tt9', ['tt9'], true); SearchHistory.add('prima');
  Store.set('sofa', ['p1']);
  const before = disk();
  assert.ok(People.toggle('guest'));
  same(cont(), ['tt5']);   // l'elenco di chi è seduto si vede ancora
  Progress.save(point('tt7')); Progress.save(done('tt1:1:1')); Progress.hideMeta('tt5');
  Seen.mark('tt9', ['tt9'], false); SearchHistory.add('segreta'); SearchHistory.clear(); SearchHistory.add('altra');
  Tonight.dismiss({ key: 'movie:1' }); Tonight.markShown([{ key: 'movie:2' }]);
  Store.set('lastStream.tt7', { name: 'x' }); Store.set('tv.last', 'canale');
  same(cont().sort(), ['tt1:1:1 finito', 'tt7']); assert.equal(Progress.get('tt7').time, 500);
  assert.equal(next(), 'tt1:1:2'); same(SearchHistory.list(), ['altra']);
  assert.equal(disk(), before);
  assert.ok(People.toggle('guest'));
  assert.equal(disk(), before);
  same(cont(), ['tt5']); assert.ok(Seen.has('tt9', 'tt9')); same(SearchHistory.list(), ['prima']); same(Tonight.dismissed(), []);
});
await test('ospite da solo: parte da zero, non può alzarsi per ultimo, e se l\'app si chiude torna il gruppo di prima', () => {
  three(); Progress.save(point('tt5')); Seen.mark('tt9', ['tt9'], true); Store.set('sofa', ['p1', anna]);
  People.toggle('guest'); People.toggle('p1'); People.toggle(anna);
  same(People.present(), ['guest']); same(People.seats().map((p) => p.name), ['Ospite']);
  same(cont(), []); assert.ok(!Seen.has('tt9', 'tt9'));
  assert.equal(People.toggle('guest'), false);
  Progress.save(done('tt1:1:1')); assert.ok(Seen.has('tt1', 'tt1:1:1'));
  same(JSON.parse(store.sofa), ['p1', anna]); assert.ok(!disk().includes('tt1:1:1'));
  People.toggle(bea); assert.ok(People.toggle('guest'));
  same(People.present(), [bea]); same(JSON.parse(store.sofa), [bea]); assert.ok(!Seen.has('tt1', 'tt1:1:1'));
});
await test('ospite: Refract non segna nulla; Stremio non compare se è da solo', () => {
  three(); store['refract.tokens'] = JSON.stringify({ access: 'x', refresh: 'y', exp: now + HOUR });
  Refract.flush = () => synced.push('inviato');
  const ep = { meta: serie, type: 'series', video: serie.videos[0] };
  People.toggle('guest');
  assert.ok(!Refract.writable(ep)); Refract.sync(serie, serie.videos, true); same(synced, []); assert.ok(!('refract.queue' in store));
  assert.ok(Library.watched() !== null && People.seated(Library.owner()));
  People.toggle('p1'); assert.ok(!People.seated(Library.owner()));
  People.toggle('p1'); People.toggle('guest'); assert.ok(Refract.writable(ep));
});
await test('togliere una persona con l\'ospite seduto vale davvero', () => {
  three(); sit(anna); Progress.save(done('tt1:1:1')); sit('p1');
  People.toggle('guest'); Seen.mark('tt9', ['tt9'], true); assert.ok(People.remove(anna)); People.toggle('guest');
  assert.ok(!disk().includes(anna)); same(People.present(), ['p1']); assert.ok(!Seen.has('tt9', 'tt9'));
});
const ask = (id) => Together.missing('tt1', id);
await test('"Aspettami": solo per le serie guardate insieme, se manca qualcuno che non ha visto l\'episodio', () => {
  three();
  sit('p1', anna); Progress.save(done('tt1:1:1')); Progress.save(done('tt1:1:2'));
  same(ask('tt1:1:3'), []);          // ci sono tutti
  sit('p1'); same(ask('tt1:1:3'), [anna]);
  same(ask('tt1:1:1'), []);          // lo rivede
  same(Together.missing('tt2', 'tt2:1:1'), []);
  sit(bea); same(ask('tt1:1:3'), []);   // non c'entra
  sit('p1', bea); same(ask('tt1:1:3'), [anna]);
  sit(anna); Seen.mark('tt1', ['tt1:1:3'], true);
  sit('p1'); same(ask('tt1:1:3'), []); same(ask('tt1:1:4'), [anna]);   // Anna era già andata avanti
  assert.equal(Together.rewatch(serie, [anna]).id, 'tt1:1:2');
  Together.agree('tt1', [anna]); same(ask('tt1:1:4'), []);
  Together.agreed.tt1.at -= 7 * HOUR; same(ask('tt1:1:4'), [anna]);
  sit('p1', anna); Progress.hideMeta('tt1'); sit('p1'); same(ask('tt1:1:4'), []);   // tolta: non la seguono più
});
await test('"Aspettami": chi manca in più rispetto a quanto deciso si chiede; con l\'ospite da solo mai', () => {
  three();
  sit('p1', anna); Progress.save(done('tt1:1:1')); sit('p1', bea); Progress.save(done('tt1:1:1'));
  sit('p1'); same(ask('tt1:1:2'), [anna, bea]);
  Together.agree('tt1', [anna]); same(ask('tt1:1:2').sort(), [anna, bea].sort());
  People.toggle('guest'); assert.equal(ask('tt1:1:2').length, 2); People.toggle('p1'); same(ask('tt1:1:2'), []);
});
await test('pallino: chi segue la stessa serie senza i presenti; mai per i film', () => {
  three();
  sit(anna); Progress.save(point('tt1:1:1')); Progress.save(point('tt5'));
  sit('p1', bea); Progress.save(point('tt1:1:1'));
  const dots = () => Object.fromEntries(Object.entries(Together.followers()).map(([k, l]) => [k, l.map((p) => p.id)]));
  same(dots(), { tt1: [anna] });
  sit('p1'); same(dots(), { tt1: [anna] });
  sit(anna); same(dots(), { tt1: ['p1', bea] });
});
await test('pallino sugli episodi: quelli visti o iniziati da chi segue la serie per conto suo', () => {
  three();
  sit(anna); Progress.save(done('tt1:1:1')); Progress.save(point('tt1:1:2', { label: 'S01E02' }));
  sit('p1');
  const a = Together.apart('tt1');
  same(a.map((x) => [x.person.id, x.last.label]), [[anna, 'S01E02']]);
  same(serie.videos.filter((v) => a[0].has(v)).map((v) => v.episode), [1, 2]);
  same(Together.apart('tt2'), []);
  sit('p1', anna); same(Together.apart('tt1'), []);
  sit('p1'); People.toggle('guest'); People.toggle('p1');   // l'ospite da solo non vede gli altri
  same(Together.apart('tt1'), []); same(Together.followers(), {});
});
await test('"Aspettami" passando al successivo: una conferma sola, anche dopo "Guarda lo stesso"', () => {
  three();
  sit('p1', anna); Progress.save(done('tt1:1:1')); sit('p1');
  Together.agree('tt1', [anna]);
  same(ask('tt1:1:2'), []); same(Together.missing('tt1', 'tt1:1:2', true), [anna]);
  Together.agree('tt1', [anna], true);
  same(Together.missing('tt1', 'tt1:1:3', true), []); same(ask('tt1:1:3'), []);
});
await test('recupero: gli episodi che mancano a chi è seduto', () => {
  three();
  Seen.mark('tt1', ['tt1:1:1', 'tt1:1:2', 'tt1:1:4'], true);
  sit(anna); Seen.mark('tt1', ['tt1:1:1', 'tt1:1:3'], true);
  same(Together.behind(serie), []);
  sit('p1', anna);
  const b = Together.behind(serie);
  same(b.map((x) => [x.person.id, x.videos.map((v) => v.episode)]), [['p1', [3]], [anna, [2, 4]]]);
  assert.equal(Together.ranges(serie, b[1].videos), 'S01E02, S01E04');
  assert.equal(Together.ranges(serie, serie.videos), 'S01E01–S01E04');
  People.toggle('guest'); assert.equal(Together.behind(serie).length, 2);
});
await test('personaggi: le scelte restano con la persona, quelle sconosciute tornano alla prima voce', () => {
  const look = Look.random(), p = People.add('Anna', '#fff', look);
  same(People.get(p.id).look, JSON.parse(JSON.stringify(look)));
  People.update(p.id, 'Anna', '#000'); same(People.get(p.id).look, JSON.parse(JSON.stringify(look)));
  People.update(p.id, 'Anna', '#000', { ...look, hair: 'afro' }); assert.equal(People.get(p.id).look.hair, 'afro');
  same(Look.fix({ hair: 'boh', skin: 'dark' }), { skin: 'dark', hair: 'none', beard: 'none', hairColor: 'brown', glasses: 'none', extra: 'none' });
  for (let i = 0; i < 300; i++) { const r = Look.random(); same(Look.fix(r), { ...r }); }
});
await test('personaggi: ogni voce ha il suo disegno', () => {
  const draw = (look) => { const l = SofaArt.layers({ color: '#fff', look }); return l.back + l.head; }, seen = new Set();
  const all = Look.PARTS.flatMap((k) => Look[k].slice(1).map((o) => ({ hair: 'short', [k]: o.v })));
  for (const look of [{ hair: 'none' }, ...all.filter((l) => l.hair !== 'short' || Object.keys(l).length > 1), { hair: 'short' }]) {
    const s = draw(look); assert.ok(!/undefined|NaN/.test(s)); assert.ok(!seen.has(s), JSON.stringify(look)); seen.add(s);
  }
  assert.ok(!/undefined|NaN/.test(SofaArt.mini([People.GUEST, { color: '#fff', look: Look.random() }])));
});
console.log(`✔ persone: ${n} test superati`);
