/* Salotto — disegni delle persone e del divano piccolo (SVG in linea). */
'use strict';

var SofaArt = {
  /* una persona: corpo del suo colore con l'iniziale */
  person: function (name, color) {
    var box = h('div');
    box.innerHTML = '<svg viewBox="0 0 220 300"><path d="M18 300V214c0-46 40-70 92-70s92 24 92 70v86z" fill="' + color + '"/>' +
      '<path d="M88 118h44v34c0 12-10 20-22 20s-22-8-22-20z" fill="#e3bd9c"/><circle cx="110" cy="78" r="60" fill="#f3d3b5"/>' +
      '<circle cx="89" cy="76" r="7" fill="#2b2430"/><circle cx="131" cy="76" r="7" fill="#2b2430"/>' +
      '<path d="M90 98q20 18 40 0" fill="none" stroke="#2b2430" stroke-width="6" stroke-linecap="round"/>' +
      '<text x="110" y="238" text-anchor="middle" font-family="Outfit, sans-serif" font-size="54" font-weight="800" fill="#0b0d12"></text></svg>';
    box.querySelector('text').textContent = name.charAt(0).toUpperCase();
    return box.firstChild;
  },
  /* il divano nella barra in alto: una testa colorata per ogni persona seduta */
  mini: function (colors) {
    var w = 32 + colors.length * 24, s = '<svg width="' + w + '" height="38" viewBox="0 0 ' + w + ' 38">';
    s += '<rect x="8" y="14" width="' + (w - 16) + '" height="20" rx="7" fill="#717a99"/>';
    colors.forEach(function (c, i) {
      var x = 28 + i * 24;
      s += '<circle cx="' + x + '" cy="10" r="8" fill="' + c + '"/><rect x="' + (x - 10) + '" y="19" width="20" height="14" rx="6" fill="' + c + '"/>';
    });
    return s + '<path d="M0 22a6 6 0 0 1 12 0v4h' + (w - 24) + 'v-4a6 6 0 0 1 12 0v10a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="#99a3c4"/></svg>';
  }
};
