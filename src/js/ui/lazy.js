/* Salotto — caricamento delle immagini (differito, con indirizzi di riserva). */
'use strict';

/* ---------- Immagini caricate solo quando servono ----------
 * Sui Samsung 2018 alcune immagini HTTPS non arrivano (certificati che il TV
 * non riconosce più, redirect, server lenti). Per non lasciare la card vuota
 * ogni immagine prova una lista di indirizzi: quello originale, poi la stessa
 * risorsa via HTTP. Il primo errore di ogni sito finisce nel log tecnico
 * (tasto BLU), così sul TV si vede subito quale server non risponde. */
var Lazy = (function () {
  var io = null, reported = {};

  function host(url) {
    var m = /^(\w+):\/\/([^/:?#]+)/.exec(url || '');
    return m ? m[1] + '://' + m[2] : String(url).slice(0, 60);
  }
  function report(url, last) {
    var key = host(url);
    if (reported[key]) return;
    reported[key] = true;
    Log.error('Immagine non caricata da', key, last ? '(nessuna alternativa)' : '(provo un indirizzo di riserva)', url);
  }
  function candidates(src) {
    var list = [src];
    if (/^\/\//.test(src)) list = ['https:' + src, 'http:' + src];
    else if (/^https:\/\//i.test(src)) list.push('http://' + src.slice(8));
    return list;
  }

  /* Carica la prima alternativa che funziona; ok(url) / fail() */
  function load(src, ok, fail) {
    var list = candidates(src), i = 0;
    function next() {
      var url = list[i++], probe = new Image();
      probe.onload = function () {
        if (probe.naturalWidth) ok(url, probe);
        else probe.onerror();
      };
      probe.onerror = function () {
        report(url, i >= list.length);
        if (i < list.length) next(); else if (fail) fail();
      };
      probe.src = url;
    }
    if (src) next(); else if (fail) fail();
  }

  function start(img) {
    var src = img.getAttribute('data-src');
    if (!src) return;
    img.removeAttribute('data-src');
    load(src, function (url) {
      img.onload = function () { img.classList.add('loaded'); };
      img.src = url;    // già in cache: si mostra subito
    }, function () {
      img.style.visibility = 'hidden';
    });
  }

  if (window.IntersectionObserver) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        // isIntersecting esiste solo da Chromium 58: sul TV (Chromium 56)
        // IntersectionObserver c'è ma quel campo è undefined, e le immagini
        // non partivano mai. intersectionRatio invece c'è da sempre.
        var r = en.boundingClientRect;
        if (!(en.intersectionRatio > 0) && (r.width || r.height)) return;
        io.unobserve(en.target);
        start(en.target);
      });
    }, { rootMargin: '600px' });
  }
  return {
    load: load,
    img: function (src, cls) {
      var img = h('img', cls);
      if (!src) return img;
      img.setAttribute('data-src', src);
      if (io) io.observe(img); else start(img);
      return img;
    }
  };
})();
