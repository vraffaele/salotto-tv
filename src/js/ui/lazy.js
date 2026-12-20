/* Salotto — caricamento differito delle immagini. */
'use strict';

/* ---------- Immagini caricate solo quando servono ---------- */
var Lazy = (function () {
  var io = null;
  if (window.IntersectionObserver) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var img = en.target;
        io.unobserve(img);
        if (img.getAttribute('data-src')) img.src = img.getAttribute('data-src');
      });
    }, { rootMargin: '600px' });
  }
  return {
    img: function (src, cls) {
      var img = h('img', cls);
      if (!src) return img;
      img.onload = function () { img.classList.add('loaded'); };
      img.onerror = function () { img.style.visibility = 'hidden'; };
      if (io) { img.setAttribute('data-src', src); io.observe(img); } else img.src = src;
      return img;
    }
  };
})();
