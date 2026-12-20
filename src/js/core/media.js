/* Salotto — immagini (fallback MetaHub), orologio, lingue. */
'use strict';

/* ---------- Immagini (fallback su MetaHub per gli ID IMDb) ---------- */
function imdbId(m) {
  var id = m && (m.imdb_id || m.imdbId || m.id || m.metaId);
  return id && /^tt\d+/.test(id) ? id.split(':')[0] : null;
}
function artFor(m) {
  var id = imdbId(m);
  return {
    bg: m.background || (id ? 'https://images.metahub.space/background/medium/' + id + '/img' : m.poster || ''),
    logo: m.logo || (id ? 'https://images.metahub.space/logo/medium/' + id + '/img' : ''),
    poster: m.poster || (id ? 'https://images.metahub.space/poster/medium/' + id + '/img' : '')
  };
}
function clockText(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

/* ---------- Lingue ---------- */
var LANGS = {
  ita: ['it', 'ita', 'italian', 'italiano'],
  eng: ['en', 'eng', 'english', 'inglese'],
  spa: ['es', 'spa', 'spanish', 'español'],
  fre: ['fr', 'fre', 'fra', 'french', 'français']
};
function langIs(code, pref) {
  if (!code || !pref || !LANGS[pref]) return false;
  return LANGS[pref].indexOf(String(code).toLowerCase()) >= 0;
}
function langName(code) {
  code = String(code || '').toLowerCase();
  for (var k in LANGS) if (LANGS[k].indexOf(code) >= 0) {
    return { ita: 'Italiano', eng: 'Inglese', spa: 'Spagnolo', fre: 'Francese' }[k];
  }
  return code ? code.toUpperCase() : 'Sconosciuta';
}
