/* Salotto — caratteristiche speciali di quello che si sta guardando (4K, HDR, Dolby), per l'avviso del player. */
'use strict';

/* video: { w, h } misurati dal player; audio: { codec, ch } della traccia in uso;
 * src: { res, hdr, hdr10p, audio } dalla descrizione della sorgente (streamInfo). Può mancare tutto.
 * Risoluzione e tipo di audio si leggono solo dal video: la descrizione serve per HDR e Atmos, che il player non indica.
 * Ritorna [{ id, over, name }], vuoto se non c'è niente di speciale. */
function videoQuality(video, audio, src) {
  var out = [], w = +(video && video.w) || 0, hh = +(video && video.h) || 0;
  var codec = String((audio && audio.codec) || '').toLowerCase().replace(/[^a-z0-9]/g, ''), ch = parseInt(audio && audio.ch, 10) || 0;
  // un film in 4K può essere alto solo 1600 righe: conta la larghezza (l'altezza serve per i vecchi 4:3)
  var uhd = w >= 3200 || hh >= 2000;
  src = src || {};
  // promette il 4K ma il video è più piccolo: è la descrizione di un altro file, non vale neanche per il resto
  if (src.res === '4K' && !uhd && (w || hh)) src = {};
  if (uhd) out.push({ id: 'res', over: 'Ultra HD', name: '4K' });
  // il Dolby Vision da solo il TV non lo riproduce; se c'è anche l'HDR10 si vede quello
  if (src.hdr) out.push({ id: 'hdr', over: 'High Dynamic Range', name: src.hdr10p ? 'HDR10+' : 'HDR' });
  if (/^e(ac3|c3)/.test(codec)) {
    // l'Atmos viaggia nel Dolby Digital+ con almeno 5.1 canali
    out.push({ id: 'audio', over: 'Dolby', name: src.audio === 'atmos' && (!ch || ch >= 6) ? 'Atmos' : 'Digital+' });
  } else if (/^ac3/.test(codec)) out.push({ id: 'audio', over: 'Dolby', name: 'Digital' });
  return out;
}
