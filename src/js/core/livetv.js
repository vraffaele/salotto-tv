/* Salotto — TV in diretta: playlist M3U, guida dei programmi XMLTV, preferiti. */
'use strict';

/* Salotto non include liste di canali: ognuno aggiunge la propria (Impostazioni → TV in diretta). */

/* ---------- M3U ---------- */
function m3uAttrs(line) {
  var out = {}, re = /([\w-]+)="([^"]*)"/g, m;
  while ((m = re.exec(line))) out[m[1].toLowerCase()] = m[2];
  return out;
}
function m3uTitle(line) {
  // il nome è dopo la prima virgola che non sta dentro le virgolette degli attributi
  var inQ = false, cut = -1;
  for (var i = 0; i < line.length && cut < 0; i++) {
    var c = line.charAt(i);
    if (c === '"') inQ = !inQ;
    else if (c === ',' && !inQ) cut = i;
  }
  return cut >= 0 ? line.slice(cut + 1).trim() : '';
}
/* Nome pulito per mostrare e confrontare: toglie (1080p), [Geo-blocked], simboli Ⓖ Ⓢ ecc. */
function tvCleanName(name) {
  return String(name || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\((?:\d{3,4}[pi]|[^)]*(?:blocked|24\/7)[^)]*)\)/gi, '')
    .replace(/[\u24B6-\u24E9\u2460-\u24FF]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function tvKey(s) {
  return tvCleanName(s).toLowerCase()
    .replace(/\bhd\b|\bsd\b|\bfhd\b|\buhd\b|\b4k\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}
function parseM3U(text) {
  var lines = String(text || '').split(/\r?\n/), list = [], byKey = {}, info = null, opts = {};
  var header = {};
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim();
    if (!l) continue;
    if (l.indexOf('#EXTM3U') === 0) { header = m3uAttrs(l); continue; }
    if (l.indexOf('#EXTINF') === 0) { info = { a: m3uAttrs(l), title: m3uTitle(l) }; opts = {}; continue; }
    if (l.indexOf('#EXTVLCOPT:') === 0) {
      var kv = l.slice(11).split('=');
      if (kv[0] === 'http-user-agent') opts.ua = kv.slice(1).join('=');
      continue;
    }
    if (l.charAt(0) === '#') continue;
    if (!info || !/^https?:\/\//i.test(l)) { info = null; continue; }
    var a = info.a, name = tvCleanName(a['tvg-name'] || info.title) || info.title;
    var chno = parseInt(a['tvg-chno'], 10);
    var key = (a['tvg-id'] ? a['tvg-id'].toLowerCase() + '|' : '') + tvKey(name) + '|' + (isNaN(chno) ? '' : chno);
    var src = { url: l, ua: opts.ua || a['http-user-agent'] || '' };
    if (byKey[key]) {
      // stesso canale con un altro indirizzo: diventa la riserva se il primo non va
      byKey[key].urls.push(src);
    } else {
      var ch = {
        id: a['tvg-id'] || '', name: name, logo: a['tvg-logo'] || '',
        group: (a['group-title'] || '').split(';')[0], chno: isNaN(chno) ? 0 : chno,
        urls: [src]
      };
      byKey[key] = ch;
      list.push(ch);
    }
    info = null;
  }
  // numerazione: quella della playlist (tvg-chno) se c'è, altrimenti in ordine
  var used = {}, next = 1;
  list.forEach(function (c) {
    if (c.chno && !used[c.chno]) { used[c.chno] = true; next = Math.max(next, c.chno + 1); } else c.chno = 0;
  });
  list.forEach(function (c) {
    if (c.chno) return;
    while (used[next]) next++;
    c.chno = next; used[next] = true;
  });
  list.sort(function (x, y) { return x.chno - y.chno; });
  return { channels: list, epgUrl: header['x-tvg-url'] || header['url-tvg'] || '' };
}

/* ---------- XMLTV ---------- */
function xmlText(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, function (m, e) {
    var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
    if (map[e.toLowerCase()]) return map[e.toLowerCase()];
    var n = e.charAt(1) === 'x' || e.charAt(1) === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return isNaN(n) ? m : String.fromCharCode(n);
  }).trim();
}
function xmltvTime(s) {
  // "20261220213000 +0100"
  var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-])?(\d{2})?(\d{2})?/.exec(String(s || '').trim());
  if (!m) return 0;
  var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  if (m[7]) t -= (m[7] === '-' ? -1 : 1) * ((+m[8]) * 60 + (+(m[9] || 0))) * 60000;
  return t;
}
function xmlAttr(tag, name) {
  var m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag);
  return m ? xmlText(m[1]) : '';
}
function xmlChild(body, name) {
  // preferisci il testo in italiano quando ce ne sono più di uno
  var re = new RegExp('<' + name + '(\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'g'), m, first = null;
  while ((m = re.exec(body))) {
    if (first === null) first = m[2];
    if (/lang="it/.test(m[1] || '')) return xmlText(m[2]);
  }
  return first === null ? '' : xmlText(first);
}

/* Lettore XMLTV a pezzi: tiene solo i canali richiesti e una finestra di tempo,
 * così anche guide da decine di MB non riempiono la memoria del TV. */
function XmltvReader(want, from, to) {
  this.want = want;          // { idMinuscolo: true }
  this.names = want._names;  // { chiaveNome: idPlaylist } per i canali senza id compatibile
  this.alias = {};           // id della guida -> id della playlist
  this.from = from; this.to = to;
  this.buf = '';
  this.progs = {};
  this.count = 0;
}
XmltvReader.prototype.push = function (text) {
  var b = this.buf + text, pos = 0;
  for (;;) {
    var s = b.indexOf('<', pos);
    if (s < 0) { pos = b.length; break; }
    var tag = b.substr(s, 11);
    if (tag.length < 11 && b.length - s < 11) { pos = s; break; }   // tag spezzato tra due pezzi
    if (/^<programme\s/.test(tag)) {
      var e = b.indexOf('</programme>', s);
      if (e < 0) { pos = s; break; }
      this.programme(b.slice(s, e));
      pos = e + 12;
    } else if (/^<channel\s/.test(tag)) {
      var ce = b.indexOf('</channel>', s);
      if (ce < 0) { pos = s; break; }
      this.channel(b.slice(s, ce));
      pos = ce + 10;
    } else {
      pos = s + 1;
    }
  }
  this.buf = b.slice(pos);
  if (this.buf.length > 200000) this.buf = '';   // elemento enorme o file non XMLTV
};
XmltvReader.prototype.channel = function (x) {
  var head = x.slice(0, x.indexOf('>') + 1), id = xmlAttr(head, 'id'), lid = id.toLowerCase();
  if (!id) return;
  if (this.want[lid]) { this.alias[lid] = this.want[lid]; return; }
  var re = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g, m;
  while ((m = re.exec(x))) {
    var k = tvKey(xmlText(m[1]));
    if (k && this.names[k] && !this.names[k].taken) {
      this.alias[lid] = this.names[k].id;
      this.names[k].taken = true;
      return;
    }
  }
};
XmltvReader.prototype.programme = function (x) {
  var head = x.slice(0, x.indexOf('>') + 1), ch = xmlAttr(head, 'channel').toLowerCase();
  var target = this.alias[ch] || this.want[ch];
  if (!target) return;
  var start = xmltvTime(xmlAttr(head, 'start')), stop = xmltvTime(xmlAttr(head, 'stop'));
  if (!start || stop < this.from || start > this.to) return;
  var list = this.progs[target] || (this.progs[target] = []);
  if (list.length >= 80) return;
  var desc = xmlChild(x, 'desc');
  if (desc.length > 320) desc = desc.slice(0, 317) + '…';
  var icon = /<icon\s[^>]*src="([^"]+)"/.exec(x);
  list.push({
    s: start, e: stop || start + 1800000, t: xmlChild(x, 'title') || 'Programma',
    st: xmlChild(x, 'sub-title'), d: desc, i: icon ? xmlText(icon[1]) : ''
  });
  this.count++;
};

/* Scarica la guida in streaming: decomprime il .gz (pako) e la passa al lettore un pezzo alla volta. */
function fetchXmltv(url, reader) {
  return withTimeout(fetch(url), 30000, url).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var decoder = new TextDecoder('utf-8'), inflator = null, first = true, bytes = 0;
    function feed(u8) {
      if (first) {
        first = false;
        if (u8.length > 1 && u8[0] === 0x1f && u8[1] === 0x8b) {
          if (!window.pako) throw new Error('decompressore non disponibile');
          inflator = new pako.Inflate();
          inflator.onData = function (out) { reader.push(decoder.decode(out, { stream: true })); };
        }
      }
      bytes += u8.length;
      if (inflator) {
        inflator.push(u8, false);
        if (inflator.err) throw new Error('file .gz danneggiato (' + inflator.msg + ')');
      } else reader.push(decoder.decode(u8, { stream: true }));
    }
    function end() {
      if (inflator) inflator.push(new Uint8Array(0), true);
      reader.push(decoder.decode());
      return bytes;
    }
    if (!r.body || !r.body.getReader) {
      return r.arrayBuffer().then(function (ab) { feed(new Uint8Array(ab)); return end(); });
    }
    var rd = r.body.getReader(), started = Date.now();
    function pump() {
      return rd.read().then(function (res) {
        if (res.done) return end();
        feed(res.value);
        if (Date.now() - started > 180000) { try { rd.cancel(); } catch (e) {} return end(); }
        return pump();
      });
    }
    return pump();
  });
}

/* ---------- LiveTV ---------- */
var LiveTV = {
  channels: [], byId: {}, epg: {}, loaded: false, loading: null,
  epgState: 'idle', epgAt: 0, listeners: [],

  /* Fino alla 0.3 c'erano liste predefinite, usate senza salvarle: chi le aveva già caricate
   * se le ritrova come proprie (l'indirizzo è nella copia salvata dei canali e della guida). */
  migrate: function () {
    if (Store.get('tv.playlist', null) !== null) return;
    var c = Store.get('tv.cache', null), g = Store.get('tv.epgCache', null);
    Store.set('tv.playlist', c && c.url ? c.url : '');
    if (Store.get('tv.epg', null) === null) Store.set('tv.epg', c && c.url && g && g.url ? g.url : '');
  },
  configured: function () { return !!this.playlistUrl(); },
  playlistUrl: function () { return Store.get('tv.playlist', '') || ''; },
  /* guida scelta da chi usa l'app, altrimenti quella indicata dalla playlist (x-tvg-url) se è una sola */
  epgUrl: function () { return Store.get('tv.epg', '') || this.headerEpg(); },
  headerEpg: function () {
    var c = Store.get('tv.cache', null), u = c && c.url === this.playlistUrl() ? String(c.epg || '').trim() : '';
    return /^https?:\/\/[^\s,]+$/i.test(u) ? u : '';
  },
  setSources: function (playlist, epg) {
    Store.set('tv.playlist', playlist || '');
    Store.set('tv.epg', epg || '');
    Store.del('tv.cache'); Store.del('tv.epgCache');
    this.loaded = false; this.loading = null; this.channels = []; this.epg = {}; this.epgAt = 0; this.epgState = 'idle';
    this.emit('channels');
  },
  onChange: function (fn) { this.listeners.push(fn); },
  emit: function (what) { this.listeners.forEach(function (fn) { try { fn(what); } catch (e) { Log.error('tv', e.message); } }); },

  setChannels: function (list) {
    var self = this;
    this.channels = list;
    this.byId = {};
    list.forEach(function (c, i) { c.uid = 'c' + c.chno; c.idx = i; self.byId[c.uid] = c; });
  },

  /* Canali: subito dalla copia salvata, poi aggiornati dalla rete se la copia ha più di 12 ore.
   * Con force la Promise restituita segue il download vero: se fallisce è rifiutata, ma i canali già
   * caricati restano e this.loading continua a darli a chi apre la sezione TV. */
  load: function (force) {
    var self = this, url = this.playlistUrl();
    if (!url) return Promise.reject(new Error('nessuna playlist'));
    if (this.loading && !force) return this.loading;
    var cache = Store.get('tv.cache', null);
    var fresh = cache && cache.url === url && Date.now() - cache.at < 12 * 3600000;
    if (cache && cache.url === url && (!force || !this.loaded)) {
      this.setChannels(cache.list);
      this.loaded = true;
      this.restoreEpg();
      if (fresh && !force) return (this.loading = Promise.resolve(this.channels));
    }
    var p = fetchText(url, 30000).then(function (txt) {
      var res = parseM3U(txt);
      if (!res.channels.length) throw new Error('la playlist non contiene canali');
      self.setChannels(res.channels);
      self.loaded = true;
      Store.set('tv.cache', { url: url, at: Date.now(), list: res.channels, epg: res.epgUrl });
      Log.info('tv: canali', res.channels.length);
      self.emit('channels');
      return self.channels;
    });
    if (this.loaded) {
      p.then(null, function (e) { Log.error('tv playlist', e.message); });
      this.loading = Promise.resolve(this.channels);
      return force ? p : this.loading;
    }
    this.loading = p.then(null, function (e) { self.loading = null; throw e; });
    return this.loading;
  },

  restoreEpg: function () {
    var c = Store.get('tv.epgCache', null);
    if (!c || c.url !== this.epgUrl() || Date.now() - c.at > 24 * 3600000) return;
    this.epg = c.progs || {};
    this.epgAt = c.at;
  },
  /* Guida: al massimo una volta ogni 6 ore (o se finisce entro 4 ore). */
  loadEpg: function (force) {
    var self = this, url = this.epgUrl();
    if (!url || !this.channels.length) return;
    if (this.epgState === 'loading') return;
    if (!force && this.epgAt && Date.now() - this.epgAt < 6 * 3600000 && this.epgHorizon() > Date.now() + 4 * 3600000) return;
    var want = { _names: {} };
    this.channels.forEach(function (c) {
      if (c.id) want[c.id.toLowerCase()] = c.uid;
      var k = tvKey(c.name);
      if (k && !want._names[k]) want._names[k] = { id: c.uid };
    });
    var now = Date.now(), reader = new XmltvReader(want, now - 3 * 3600000, now + 30 * 3600000);
    this.epgState = 'loading';
    this.emit('epg');
    Log.info('tv: scarico la guida', url);
    var t0 = Date.now();
    fetchXmltv(url, reader).then(function (bytes) {
      var n = 0;
      for (var k in reader.progs) { reader.progs[k].sort(function (a, b) { return a.s - b.s; }); n++; }
      Log.info('tv: guida letta', Math.round(bytes / 1024) + ' KB', reader.count, 'programmi per', n, 'canali in', Math.round((Date.now() - t0) / 1000) + ' s');
      self.epg = reader.progs; self.epgAt = Date.now(); self.epgState = 'ok';
      self.saveEpg(url);
      self.emit('epg');
    }, function (e) {
      Log.error('tv guida', e.message);
      self.epgState = 'error'; self.epgError = e.message;
      self.emit('epg');
    });
  },
  saveEpg: function (url) {
    // copia compatta: solo le prossime 18 ore, senza descrizioni lunghe
    var out = {}, lim = Date.now() + 18 * 3600000;
    for (var k in this.epg) {
      out[k] = this.epg[k].filter(function (p) { return p.e > Date.now() && p.s < lim; })
        .map(function (p) { return { s: p.s, e: p.e, t: p.t, st: p.st, d: p.d.slice(0, 160), i: p.i }; });
    }
    var json = JSON.stringify({ url: url, at: this.epgAt, progs: out });
    if (json.length > 1800000) { Store.del('tv.epgCache'); return; }
    try { localStorage.setItem('salotto.tv.epgCache', json); } catch (e) { Store.del('tv.epgCache'); }
  },
  epgHorizon: function () {
    var max = 0;
    for (var k in this.epg) { var l = this.epg[k]; if (l.length && l[l.length - 1].e > max) max = l[l.length - 1].e; }
    return max;
  },
  /* { now, next } per un canale, o null se la guida non lo conosce */
  nowNext: function (ch, at) {
    var l = ch && this.epg[ch.uid];
    if (!l || !l.length) return null;
    at = at || Date.now();
    for (var i = 0; i < l.length; i++) {
      if (l[i].s <= at && l[i].e > at) return { now: l[i], next: l[i + 1] || null };
      if (l[i].s > at) return { now: null, next: l[i] };
    }
    return null;
  },
  progress: function (p) { return p ? Math.max(0, Math.min(1, (Date.now() - p.s) / (p.e - p.s))) : 0; },

  byNumber: function (n) {
    for (var i = 0; i < this.channels.length; i++) if (this.channels[i].chno === n) return this.channels[i];
    return null;
  },
  step: function (ch, dir) {
    var l = this.channels;
    if (!l.length) return null;
    var i = ch ? ch.idx : -1;
    return l[((i + dir) % l.length + l.length) % l.length];
  },

  /* preferiti e ultimo canale: per id stabile (nome + numero), non per posizione */
  favKey: function (ch) { return ch.chno + '|' + tvKey(ch.name); },
  favorites: function () { return Store.get('tv.fav', []); },
  isFav: function (ch) { return this.favorites().indexOf(this.favKey(ch)) >= 0; },
  toggleFav: function (ch) {
    var f = this.favorites(), k = this.favKey(ch), i = f.indexOf(k);
    if (i >= 0) f.splice(i, 1); else f.push(k);
    Store.set('tv.fav', f);
    return i < 0;
  },
  favChannels: function () {
    var keys = this.favorites(), self = this;
    return this.channels.filter(function (c) { return keys.indexOf(self.favKey(c)) >= 0; });
  },
  setLast: function (ch) {
    var prev = Store.get('tv.last', null), k = this.favKey(ch);
    if (prev !== k) Store.set('tv.prev', prev);
    Store.set('tv.last', k);
  },
  findByKey: function (k) {
    if (!k) return null;
    for (var i = 0; i < this.channels.length; i++) if (this.favKey(this.channels[i]) === k) return this.channels[i];
    return null;
  },
  last: function () { return this.findByKey(Store.get('tv.last', null)); },
  previous: function () { return this.findByKey(Store.get('tv.prev', null)); }
};
