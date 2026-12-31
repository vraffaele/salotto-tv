/* Salotto — la regola che sceglie da sola la sorgente migliore. */
'use strict';

/* Nessuna intelligenza artificiale: un punteggio, calcolato sul TV in un istante.
 * Idea: si vuole la qualità più alta che parta in fretta e non si blocchi. Quindi
 *   + risoluzione (4K > 1080p > non indicata > 720p > SD), lingua preferita, HDR, link diretto
 *   − peso eccessivo: non conta la dimensione del file ma i Mbit/s (dimensione / durata), confrontati
 *     con quelli che la rete regge senza fatica. I torrent passano dal PC in Wi-Fi: limite più basso
 *   − file troppo compressi per la loro risoluzione (un 4K da 3 Mbit/s si vede peggio di un buon 1080p)
 *   − torrent con poche persone che lo condividono
 * Il 720p vince quindi solo se 4K e 1080p mancano o partirebbero male.
 * I pesi sono tutti qui sotto; tools/test-autopick.mjs fissa i casi che contano. */
var AutoPick = {
  RES: { '4K': 100, '1080p': 80, '720p': 40, 'SD': 10 },
  RES_UNKNOWN: 45,
  /* Mbit/s che si reggono senza fatica, per link diretti e per torrent (PC e TV in Wi-Fi) */
  PROFILES: {
    balanced: { label: 'Equilibrata', http: 40, torrent: 25 },
    quality: { label: 'Massima qualità', http: 80, torrent: 50 },
    light: { label: 'Partenza veloce', http: 18, torrent: 12 }
  },
  RACE_GAP: 32,   // quanto può valere meno della prima una sorgente provata insieme a lei
  GOOD: 75,   // da questo punteggio in su non serve aspettare gli addon più lenti

  enabled: function () { return Store.get('autoSource', true) !== false; },
  profile: function () { var p = Store.get('autoProfile', 'balanced'); return this.PROFILES[p] ? p : 'balanced'; },

  /* tutto il testo da cui si leggono le caratteristiche di una sorgente */
  text: function (s) {
    return (s.name || '') + ' ' + (s.title || s.description || '') + ' ' + ((s.behaviorHints && s.behaviorHints.filename) || '');
  },

  /* caratteristiche di una sorgente: streamInfo più quello che serve a filtri e punteggio */
  describe: function (addon, s) {
    var txt = this.text(s), f = streamInfo(txt), b = s.behaviorHints || {};
    f.addon = addon.manifest.id;
    f.name = s.name || '';
    f.kind = StreamServer.isHttp(s) ? 'http' : StreamServer.isTorrent(s) ? 'torrent' : 'altro';
    f.key = f.kind === 'torrent' ? s.infoHash.toLowerCase() + ':' + (typeof s.fileIdx === 'number' ? s.fileIdx : '') : s.url || '';
    f.binge = b.bingeGroup || '';
    if (b.videoSize > 0) f.size = b.videoSize / 1048576;   // è quella del file giusto, non di tutta la stagione
    f.seeds = this.seeds(txt);
    f.headers = !!b.proxyHeaders;
    f.cam = /\b(CAM|HD-?CAM|CAM-?RIP|TELESYNC|HD-?TS|TS-?RIP|TELECINE|SCREENER|DVD-?SCR)\b/.test(txt);
    f.stereo3d = /\b(3D|H-?SBS|H-?OU)\b/.test(txt);
    f.hi10 = f.codec === 'h264' && /\b10-?bits?\b|\bhi10p?\b/i.test(txt);   // l'H.264 a 10 bit il TV non lo decodifica
    return f;
  },
  /* quante persone condividono il torrent, se l'addon lo scrive; null = non si sa */
  seeds: function (txt) {
    var m = txt.match(/(?:👤|👥|🌱)\s*(\d+)/) || txt.match(/\bseed(?:er)?s?\s*[:=]?\s*(\d+)/i) || txt.match(/(\d+)\s*seed(?:er)?s?\b/i);
    return m ? parseInt(m[1], 10) : null;
  },

  /* "148 min", "2h 28min", "1h", 95 → minuti; 0 se non si capisce */
  minutes: function (runtime) {
    var t = String(runtime || ''), hh = t.match(/(\d+)\s*h/i), mm = t.match(/(\d+)\s*(?:m|$)/i);
    return (hh ? +hh[1] * 60 : 0) + (mm ? +mm[1] : 0);
  },
  /* contesto della scelta. p: { meta, video, type }; last: ultima sorgente usata per questo titolo */
  context: function (p, last) {
    var series = !!p.video, min = this.minutes(p.meta && p.meta.runtime);
    return {
      series: series, minutes: min >= 5 ? min : series ? 45 : 110,
      lang: Store.get('lang', 'ita'), profile: this.profile(), last: last || null,
      pcOff: StreamServer.isOffline(), maxMbps: 0
    };
  },
  /* Mbit/s medi del file; 0 = non si sa */
  mbps: function (f, ctx) {
    var v = f.size ? f.size * 8.388608 / (ctx.minutes * 60) : 0;
    if (v > 120) v = 0;   // impossibile per un video solo: è la dimensione di tutta la stagione
    if (!v && f.remux) v = f.res === '4K' ? 60 : 30;
    return v;
  },

  /* può partire da sola? (l'elenco a mano resta libero di provarla) */
  eligible: function (f, ctx) {
    if (f.kind !== 'http' && f.kind !== 'torrent') return false;
    if (f.kind === 'torrent' && (ctx.pcOff || f.seeds === 0)) return false;
    if (!streamCompatible(f) || f.hi10 || f.headers || f.cam || f.stereo3d) return false;
    if (ctx.maxMbps) { var v = this.mbps(f, ctx); if (!v || v > ctx.maxMbps) return false; }
    return true;
  },

  /* due file dello stesso torrent sono la stessa sorgente */
  sourceId: function (f) { return f.kind === 'torrent' ? f.key.split(':')[0] : f.key; },
  /* quello che si salva di una sorgente per ritrovarla; info serve solo al player, per l'avviso con le qualità */
  ref: function (f) {
    return { addon: f.addon, name: f.name, binge: f.binge || null, key: f.key, info: { res: f.res, hdr: f.hdr, hdr10p: f.hdr10p, audio: f.audio } };
  },

  sameAsLast: function (f, last) {
    if (!last || f.addon !== last.addon) return false;
    return last.binge ? f.binge === last.binge : f.name === last.name;
  },

  score: function (f, ctx) {
    var pts = f.res ? this.RES[f.res] : this.RES_UNKNOWN, torrent = f.kind === 'torrent';
    var v = this.mbps(f, ctx), limit = this.PROFILES[ctx.profile][torrent ? 'torrent' : 'http'];
    if (v > limit) pts -= Math.min(150, (v / limit - 1) * 100);
    var full = f.res === '4K' ? 14 : f.res === '1080p' ? (f.codec === 'hevc' ? 5 : 8) : 0;
    if (v && v < full) pts -= (1 - v / full) * 40;
    if (!v && torrent) pts -= 8;
    if (torrent) {
      if (f.seeds === null) pts -= 12;
      else if (f.seeds < 5) pts -= 60;
      else if (f.seeds < 10) pts -= 35;
      else if (f.seeds < 20) pts -= 15;
      else if (f.seeds < 50) pts -= 5;
    } else pts += 12;
    if (ctx.lang === 'ita' && f.ita) pts += 30;
    if (f.hdr) pts += 6;
    if (f.audio) pts += 3;
    // scelta a mano per questo titolo: si rispetta anche la volta dopo
    if (this.sameAsLast(f, ctx.last)) pts += ctx.last.manual ? 70 : 8;
    return pts;
  },

  /* la migliore di list (elementi con ._f = describe(...)), oppure null; a parità vince chi ha più
   * condivisioni, poi l'ordine di arrivo. skip(f) → true esclude una sorgente */
  best: function (list, ctx, skip) { return this.top(list, ctx, skip, 1)[0] || null; },
  /* le prime n da provare insieme: solo quelle non troppo peggiori della prima (il 720p non entra
   * in gara con un buon 1080p solo perché parte prima), e un torrent una volta sola */
  top: function (list, ctx, skip, n) {
    var self = this, all = [], out = [], hashes = {};
    list.forEach(function (x, i) {
      if (self.eligible(x._f, ctx) && !(skip && skip(x._f))) all.push({ x: x, i: i, pts: self.score(x._f, ctx), seeds: x._f.seeds || 0 });
    });
    all.sort(function (a, b) { return b.pts - a.pts || b.seeds - a.seeds || a.i - b.i; });
    all.forEach(function (a) {
      var f = a.x._f, id = self.sourceId(f);
      if (out.length >= n || hashes[id] || a.pts < all[0].pts - self.RACE_GAP) return;
      hashes[id] = true;
      out.push(a.x);
    });
    return out;
  },

  /* perché proprio questa, in parole: ["nella tua lingua", "18 Mbit/s: peso giusto", …] */
  why: function (f, ctx) {
    var out = [], v = this.mbps(f, ctx), torrent = f.kind === 'torrent';
    var limit = this.PROFILES[ctx.profile][torrent ? 'torrent' : 'http'];
    if (this.sameAsLast(f, ctx.last) && ctx.last.manual) out.push('come l\'ultima che hai scelto tu');
    if (ctx.lang === 'ita' && f.ita) out.push('in italiano');
    if (v) out.push(Math.max(1, Math.round(v)) + ' Mbit/s' + (v <= limit ? ': peso giusto per il Wi-Fi' : ': pesante per il Wi-Fi'));
    if (!torrent) out.push('link diretto');
    else if (f.seeds) out.push(f.seeds + (f.seeds === 1 ? ' persona la condivide' : ' persone la condividono'));
    return out;
  }
};
