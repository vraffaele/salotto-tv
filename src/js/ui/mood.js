/* Salotto — atmosfera: i colori di chi è sul divano, mescolati nello sfondo. */
'use strict';

/* Due strati di macchie sfumate che si muovono piano in direzioni diverse (solo transform): dove si toccano
 * i colori si mescolano. Sono disegnati a metà grandezza e ingranditi, per pesare meno sulla GPU del TV. */
var Mood = {
  paint: function (box) {
    var key, colors = People.seats().map(function (p) { return p.color; }), layers = ['', ''], n = colors.length;
    var on = People.list().length > 1 || People.guest;   // chi guarda sempre da solo non nota cambiamenti
    box.classList.toggle('on', on);
    key = colors.join();
    if (!on || box._key === key) return;
    box._key = key;
    colors.forEach(function (c, i) {
      var x = n === 1 ? 30 : 12 + 76 * i / (n - 1), y = i % 2 ? 40 : 78, rgb = Mood.rgb(c);
      layers[i % 2] += (layers[i % 2] ? ',' : '') + 'radial-gradient(ellipse 46% 60% at ' + x + '% ' + y + '%, rgba(' + rgb + ',0.3) 0%, rgba(' + rgb + ',0) 100%)';
    });
    box.innerHTML = '';
    layers.forEach(function (bg) {
      var el = h('i');
      el.style.background = bg || 'none';
      box.appendChild(el);
    });
  },
  rgb: function (hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }).join(); }
};
