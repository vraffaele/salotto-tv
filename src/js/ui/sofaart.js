/* Salotto — disegni delle persone e del divano piccolo (SVG in linea). */
'use strict';

/* Riquadro 220 x 300; la testa è un cerchio di raggio 60 in (110, 78). Capelli e accessori alti possono uscire sopra.
 * Ogni pezzo è una stringa SVG che prende il colore dal gruppo in cui sta. */
var SofaArt = {
  /* dietro alla testa e alle spalle */
  HAIR_BACK: {
    afro: '<circle cx="110" cy="64" r="84"/>',
    bob: '<path d="M110 4C58 4 38 40 38 82v46c0 12 8 18 20 18h104c12 0 20-6 20-18V82c0-42-20-78-72-78z"/>',
    long: '<path d="M110 4C56 4 38 44 38 92c0 44-4 72-16 98h176c-12-26-16-54-16-98 0-48-18-88-72-88z"/>',
    tail: '<path d="M146 22c44-16 66 16 58 62-4 28 8 48-8 76-30-12-44-44-38-80z"/>',
    bun: '<circle cx="110" cy="0" r="27"/>'
  },
  /* sulla fronte */
  HAIR_FRONT: {
    short: '<path d="M49 84C42 30 74 8 110 8s68 22 61 76c-5-20-13-34-27-40-22 7-46 7-68 0-14 6-22 20-27 40z"/>',
    quiff: '<path d="M49 82C44 46 54 28 70 20 84-8 134-16 166 8c-1 9-6 14-12 17 14 12 20 32 17 57-5-18-12-28-22-34-28 6-58 2-76-6-12 8-20 20-24 40z"/>',
    spiky: '<path d="M49 84L34 48l22 0-8-34 30 12 8-36 26 26 26-26 6 36 32-12-10 34 22 0-17 36c-5-20-13-32-27-38-22 7-46 7-68 0-14 6-22 18-27 38z"/>',
    curly: '<path d="M52 66C52 34 76 14 110 14s58 20 58 52c-20-26-96-26-116 0z"/><circle cx="52" cy="66" r="19"/><circle cx="60" cy="38" r="21"/><circle cx="84" cy="18" r="22"/>' +
      '<circle cx="112" cy="10" r="22"/><circle cx="139" cy="19" r="22"/><circle cx="161" cy="39" r="21"/><circle cx="168" cy="66" r="19"/>',
    afro: '<path d="M46 82C42 30 74 8 110 8s68 22 64 74c-8-26-30-38-64-38S54 56 46 82z"/>',
    bob: '<path d="M46 80C42 30 74 8 110 8s68 22 64 72c-6-12-12-18-22-20-26-4-58-4-84 0-10 2-16 8-22 20z"/>',
    long: '<path d="M110 10C68 10 44 40 48 98c10-20 46-34 62-62 16 28 52 42 62 62 4-58-20-88-62-88z"/>',
    pulled: '<path d="M49 82C44 32 74 10 110 10s66 22 61 72C162 54 140 40 110 40S58 54 49 82z"/>',
    braids: '<path d="M110 10C68 10 44 40 48 90c12-14 46-30 62-54 16 24 50 40 62 54 4-50-20-80-62-80z"/>' +
      '<circle cx="44" cy="104" r="17"/><circle cx="39" cy="130" r="16"/><circle cx="35" cy="154" r="14"/><path d="M27 166h16l5 24H22z"/>' +
      '<circle cx="176" cy="104" r="17"/><circle cx="181" cy="130" r="16"/><circle cx="185" cy="154" r="14"/><path d="M177 166h16l5 24h-26z"/>'
  },
  BEARD: {
    moustache: '<path d="M110 90c-10-8-32-4-38 12 14 4 32 3 38-4 6 7 24 8 38 4-6-16-28-20-38-12z"/>',
    goatee: '<path d="M92 114c6-6 30-6 36 0 3 18-6 34-18 34s-21-16-18-34z"/>',
    short: '<path d="M48 78c-2 42 26 68 62 68s64-26 62-68c-8 16-20 16-32 11-18-7-42-7-60 0-12 5-24 5-32-11z"/>',
    long: '<path d="M48 78c-6 60 24 116 62 120 38-4 68-60 62-120-8 16-20 16-32 11-18-7-42-7-60 0-12 5-24 5-32-11z"/>'
  },
  GLASSES: {
    round: '<g fill="#fff" fill-opacity=".35" stroke="#1b1e29" stroke-width="6"><circle cx="86" cy="76" r="19"/><circle cx="134" cy="76" r="19"/><path d="M105 74q5-5 10 0M67 74l-16-4M153 74l16-4" fill="none"/></g>',
    square: '<g fill="#fff" fill-opacity=".35" stroke="#1b1e29" stroke-width="7"><rect x="66" y="60" width="38" height="32" rx="6"/><rect x="116" y="60" width="38" height="32" rx="6"/><path d="M104 72h12M66 70l-15-3M154 70l15-3" fill="none"/></g>',
    sun: '<path d="M50 62h120v8l-9 4c0 16-10 24-24 24-13 0-21-9-23-22h-8c-2 13-10 22-23 22-14 0-24-8-24-24l-9-4z" fill="#12141c"/><path d="M72 72l12 0-10 16zM126 72l12 0-10 16z" fill="#fff" fill-opacity=".45"/>'
  },
  /* cappelli nel colore della persona, il resto in colori che si vedono su tutti i capelli */
  EXTRA: {
    cap: '<path d="M44 58C42 12 72-8 110-8s68 20 66 66z"/><path d="M42 48c36-12 100-12 136 0 18 4 28 12 26 22-54-14-120-14-168-6-6-6-2-14 6-16z"/><path d="M42 48c36-12 100-12 136 0 18 4 28 12 26 22-54-14-120-14-168-6-6-6-2-14 6-16z" fill="#000" fill-opacity=".35"/><circle cx="110" cy="-8" r="6"/>',
    beanie: '<circle cx="110" cy="-18" r="17" fill="#fff"/><path d="M46 50C44 8 74-12 110-12s66 20 64 62z"/><rect x="40" y="34" width="140" height="28" rx="12" fill="#fff"/><rect x="40" y="34" width="140" height="28" rx="12" fill-opacity=".45"/>',
    headphones: '<path d="M46 76C36-16 184-16 174 76" fill="none" stroke="#e9ecf3" stroke-width="12"/><rect x="28" y="56" width="28" height="50" rx="13" stroke="#e9ecf3" stroke-width="5"/><rect x="164" y="56" width="28" height="50" rx="13" stroke="#e9ecf3" stroke-width="5"/>',
    bow: '<g fill="#ff4f93" stroke="#fff" stroke-width="4" stroke-linejoin="round"><path d="M150 22L112 4c-6 14-4 28 4 40zM150 22l38-18c6 14 4 28-4 40z"/><circle cx="150" cy="23" r="10"/></g>',
    crown: '<path d="M62 28L52-22l32 20L110-36l26 34 32-20-10 50c-30-8-66-8-96 0z" fill="#ffd04a" stroke="#d99a10" stroke-width="4" stroke-linejoin="round"/><circle cx="110" cy="6" r="7" fill="#e5304a"/><circle cx="80" cy="10" r="5" fill="#3b9cff"/><circle cx="140" cy="10" r="5" fill="#3b9cff"/>'
  },
  /* testa, capelli, barba e accessorio; il viso si può saltare, da piccolo non si vedrebbe */
  layers: function (p, tiny) {
    var l = Look.fix(p.look), skin = Look.option('skin', l.skin), hair = Look.option('hairColor', l.hairColor).color, hat = l.extra === 'cap' || l.extra === 'beanie';
    var back = this.HAIR_BACK[l.hair] || '', front = this.HAIR_FRONT[l.hair] || (l.hair === 'none' ? '' : this.HAIR_FRONT.pulled);
    if (hat) {   // sotto un cappello i capelli alti non ci stanno
      if (l.hair === 'bun') back = '';
      if (l.hair === 'afro' || l.hair === 'curly') back = '<circle cx="110" cy="88" r="71"/>';
      if (['quiff', 'spiky', 'curly'].indexOf(l.hair) >= 0) front = this.HAIR_FRONT.short;
    }
    var full = l.beard === 'short' || l.beard === 'long', ink = '#1f1a22', face = '';
    if (!tiny) {
      face = '<g fill="' + ink + '"><circle cx="88" cy="76" r="7.5"/><circle cx="132" cy="76" r="7.5"/></g><g fill="#fff"><circle cx="90.5" cy="73.5" r="2.5"/><circle cx="134.5" cy="73.5" r="2.5"/></g>';
      face += full ? '<path d="M90 103h40c-2 13-10 19-20 19s-18-6-20-19z" fill="#fff" stroke="' + ink + '" stroke-width="4" stroke-linejoin="round"/>'
        : '<path d="M90 ' + (l.beard === 'moustache' ? 108 : 98) + 'q20 ' + (l.beard === 'none' ? 18 : 14) + ' 40 0" fill="none" stroke="' + ink + '" stroke-width="6" stroke-linecap="round"/>';
    }
    return {
      back: '<g fill="' + hair + '">' + back + '</g>',
      skin: skin,
      head: '<circle cx="110" cy="78" r="60" fill="' + skin.color + '"/><g fill="' + hair + '">' + (this.BEARD[l.beard] || '') + '</g>' + face +
        '<g fill="' + hair + '">' + front + '</g>' + (this.GLASSES[l.glasses] || '') + '<g fill="' + p.color + '">' + (this.EXTRA[l.extra] || '') + '</g>'
    };
  },
  /* una persona ({ name, color, look }): corpo del suo colore con l'iniziale */
  person: function (p) {
    var box = h('div'), l = this.layers(p);
    box.innerHTML = '<svg viewBox="0 0 220 300">' + l.back + '<path d="M18 300V214c0-46 40-70 92-70s92 24 92 70v86z" fill="' + p.color + '"/>' +
      '<path d="M88 118h44v34c0 12-10 20-22 20s-22-8-22-20z" fill="' + l.skin.shade + '"/>' + l.head +
      '<text x="110" y="246" text-anchor="middle" font-family="Outfit, sans-serif" font-size="54" font-weight="800" fill="#0b0d12"></text></svg>';
    box.querySelector('text').textContent = People.nameOf(p).charAt(0).toUpperCase();
    return box.firstChild;
  },
  /* il divano nella barra in basso della Home: chi è seduto, senza i dettagli minuti */
  mini: function (people) {
    var self = this, w = 32 + people.length * 24, s = '<svg width="' + w + '" height="38" viewBox="0 0 ' + w + ' 38"><rect x="8" y="14" width="' + (w - 16) + '" height="20" rx="7" fill="#717a99"/>';
    people.forEach(function (p, i) {
      var x = 28 + i * 24, l = self.layers(p, true), k = 0.15;
      s += '<g transform="translate(' + (x - 110 * k) + ' ' + (10 - 78 * k) + ') scale(' + k + ')">' + l.back + '</g><rect x="' + (x - 11) + '" y="18" width="22" height="14" rx="6" fill="' + p.color + '"/>' +
        '<g transform="translate(' + (x - 110 * k) + ' ' + (10 - 78 * k) + ') scale(' + k + ')">' + l.head + '</g>';
    });
    return s + '<path d="M0 24a6 6 0 0 1 12 0v5h' + (w - 24) + 'v-5a6 6 0 0 1 12 0v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="#99a3c4"/></svg>';
  }
};
