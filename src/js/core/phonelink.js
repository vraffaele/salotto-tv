/* Salotto — mandare un testo dal telefono al TV (per esempio l'indirizzo di una playlist),
 * senza scriverlo col telecomando.
 *
 * Non c'è un server di Salotto: si usa ntfy.sh, un servizio pubblico e gratuito di messaggi.
 * Il TV sceglie un "argomento" a caso (salotto-xxxxxxxxxxxx) e mostra un QR che apre la sua
 * pagina sul telefono; lì si incolla il testo e si preme invio. Il TV legge i messaggi arrivati
 * dopo l'apertura del pannello. Chiunque conosca l'argomento può leggerlo o scriverci, quindi
 * va bene per indirizzi di playlist, non per password. */
'use strict';

var PHONE_RELAY = 'https://ntfy.sh/';

var PhoneLink = {
  topic: null, since: 0, timer: null, seen: {},

  newTopic: function () {
    var abc = 'abcdefghijkmnpqrstuvwxyz23456789', t = 'salotto-';
    for (var i = 0; i < 12; i++) t += abc.charAt(Math.floor(Math.random() * abc.length));
    return t;
  },
  /* indirizzo da aprire sul telefono */
  url: function () { return PHONE_RELAY + this.topic; },

  /* comincia ad ascoltare; onText(testo) per ogni messaggio nuovo */
  start: function (onText) {
    var self = this;
    this.stop();
    if (!this.topic) this.topic = this.newTopic();
    this.since = Math.floor(Date.now() / 1000) - 5;
    this.onText = onText;
    this.timer = setInterval(function () { self.poll(); }, 3000);
  },
  stop: function () { clearInterval(this.timer); this.timer = null; this.onText = null; },

  poll: function () {
    var self = this, cb = this.onText;
    if (!cb || this.busy) return;
    this.busy = true;
    fetchText(PHONE_RELAY + this.topic + '/json?poll=1&since=' + this.since, 10000).then(function (txt) {
      self.busy = false;
      String(txt || '').split('\n').forEach(function (line) {
        var m = null;
        try { m = line ? JSON.parse(line) : null; } catch (e) {}
        if (!m || m.event !== 'message' || self.seen[m.id]) return;
        self.seen[m.id] = true;
        if (m.time >= self.since) self.since = m.time;
        if (self.onText === cb && m.message) cb(String(m.message));
      });
    }, function (e) { self.busy = false; Log.error('telefono', e.message); });
  },

  /* QR disegnato su un <canvas> (matrice da lib/qrcode.js): niente immagini da decodificare */
  qrCanvas: function (text, px) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = px;
    try {
      if (!window.qrcode) throw new Error('lib/qrcode.js non caricata');
      var q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      var n = q.getModuleCount(), cell = Math.floor(px / n), off = Math.floor((px - cell * n) / 2);
      var g = cv.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, px, px);
      g.fillStyle = '#000000';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(off + c * cell, off + r * cell, cell, cell);
      }
    } catch (e) { Log.error('qr', e.message); }
    return cv;
  }
};

/* Indirizzi in un testo arrivato dal telefono: { playlist, epg } (la guida si riconosce da .xml o "epg") */
function splitTvLinks(text) {
  var urls = String(text || '').match(/https?:\/\/[^\s"'<>]+/gi) || [], out = { playlist: '', epg: '' };
  urls.forEach(function (u) {
    u = u.replace(/[),.;]+$/, '');
    var guide = /\.xml(\.gz)?(\?|$)|xmltv|epg/i.test(u) && !/\.m3u8?(\?|$)/i.test(u);
    if (guide) { if (!out.epg) out.epg = u; } else if (!out.playlist) out.playlist = u;
  });
  return out;
}
