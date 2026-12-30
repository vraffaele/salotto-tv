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
  return LANGS[pref].indexOf(langCode(code)) >= 0;
}
/* 'it-IT' → 'it' */
function langCode(code) { return String(code || '').trim().toLowerCase().split(/[-_ ]/)[0]; }
/* nomi delle altre lingue, coi codici usati da OpenSubtitles e nei file */
var LANG_NAMES = {
  ara: 'Arabo', ben: 'Bengalese', bos: 'Bosniaco', bul: 'Bulgaro', cat: 'Catalano', ces: 'Ceco', cze: 'Ceco', chi: 'Cinese',
  zho: 'Cinese', zht: 'Cinese tradizionale', zhe: 'Cinese e inglese', dan: 'Danese', deu: 'Tedesco', ger: 'Tedesco', ell: 'Greco', gre: 'Greco',
  est: 'Estone', eus: 'Basco', baq: 'Basco', fas: 'Persiano', per: 'Persiano', fin: 'Finlandese', glg: 'Galiziano', heb: 'Ebraico', hin: 'Hindi',
  hrv: 'Croato', hun: 'Ungherese', ind: 'Indonesiano', isl: 'Islandese', ice: 'Islandese', jpn: 'Giapponese', kor: 'Coreano',
  lav: 'Lettone', lit: 'Lituano', mal: 'Malayalam', mkd: 'Macedone', mac: 'Macedone', msa: 'Malese', may: 'Malese', nld: 'Olandese', dut: 'Olandese',
  nor: 'Norvegese', nob: 'Norvegese', pob: 'Portoghese (Brasile)', pol: 'Polacco', por: 'Portoghese', ron: 'Rumeno', rum: 'Rumeno', rus: 'Russo',
  slk: 'Slovacco', slo: 'Slovacco', slv: 'Sloveno', spl: 'Spagnolo (America Latina)', sqi: 'Albanese', alb: 'Albanese', srp: 'Serbo', swe: 'Svedese',
  tam: 'Tamil', tel: 'Telugu', tha: 'Thailandese', tur: 'Turco', ukr: 'Ucraino', vie: 'Vietnamita',
  ar: 'Arabo', cs: 'Ceco', da: 'Danese', de: 'Tedesco', el: 'Greco', fi: 'Finlandese', he: 'Ebraico', hi: 'Hindi', hr: 'Croato', hu: 'Ungherese',
  ja: 'Giapponese', ko: 'Coreano', nl: 'Olandese', no: 'Norvegese', pl: 'Polacco', pt: 'Portoghese', ro: 'Rumeno', ru: 'Russo', sv: 'Svedese',
  tr: 'Turco', uk: 'Ucraino', zh: 'Cinese'
};
function langName(code) {
  code = langCode(code);
  for (var k in LANGS) if (LANGS[k].indexOf(code) >= 0) {
    return { ita: 'Italiano', eng: 'Inglese', spa: 'Spagnolo', fre: 'Francese' }[k];
  }
  return LANG_NAMES[code] || (code && code !== 'und' ? code.toUpperCase() : 'Sconosciuta');
}
