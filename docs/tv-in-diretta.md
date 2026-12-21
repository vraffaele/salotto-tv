# TV in diretta

La sezione **TV** della Home mostra i canali in diretta di una **playlist M3U**, con il programma
in onda preso da una **guida XMLTV** (EPG). Il video passa dal player hardware del TV (AVPlay),
come film e serie, quindi funzionano i flussi **HLS** (`.m3u8`) e gli altri formati che AVPlay apre.

## Fonti predefinite

| | Indirizzo | Cosa contiene |
|---|---|---|
| Playlist | `https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_italy.m3u8` | Canali italiani del progetto [Free-TV/IPTV](https://github.com/Free-TV/IPTV): solo canali che le emittenti danno gratis (digitale terrestre, satellite in chiaro, siti ufficiali), con il numero del telecomando (`tvg-chno`) |
| Guida | `https://epgshare01.online/epgshare01/epg_ripper_IT1.xml.gz` | Guida XMLTV italiana di epgshare01, con gli stessi id dei canali della playlist |

Si cambiano in **Impostazioni → TV in diretta**. Va bene qualsiasi playlist M3U/M3U8 e qualsiasi guida
XMLTV, compressa `.gz` o no. Lasciando vuoto il campo della guida, la TV funziona senza "in onda ora".
Un'alternativa è la lista italiana di [iptv-org](https://github.com/iptv-org/iptv)
(`https://iptv-org.github.io/iptv/countries/it.m3u`), più lunga, divisa per genere e senza numeri dei canali.

Alcuni canali (per esempio Rai e Mediaset) sono visibili **solo dall'Italia**. Usa solo liste di canali
gratuiti e trasmessi legalmente: Salotto non include né consiglia liste a pagamento o pirata.

## Telecomando

Nella **guida** (sezione TV della Home):

| Tasto | Azione |
|---|---|
| Frecce, OK | scegli un canale e guardalo |
| 0–9 | vai al canale con quel numero |
| Rosso | aggiungi o togli dai preferiti |
| P+ / P− | riprendi l'ultimo canale visto |

Durante la **diretta**:

| Tasto | Azione |
|---|---|
| ▲ ▼ oppure P+ P− | canale successivo / precedente (il banner cambia subito, il canale dopo mezzo secondo) |
| 0–9 | numero del canale (si conferma da solo, o con OK) |
| OK, ◀, CH LIST | elenco dei canali con il programma in onda |
| ▶, INFO | mostra o nasconde il banner del programma |
| PRE-CH | torna al canale visto prima |
| Rosso | preferito |
| Verde / Giallo | audio e sottotitoli |
| Indietro | torna alla guida |

Se un canale non parte, Salotto prova da solo l'eventuale indirizzo di riserva dello stesso canale
(la playlist può elencarne più di uno), e se il segnale cade dopo qualche secondo riprova una volta.

## Come funziona

- `js/core/livetv.js` legge la playlist (`parseM3U`): nome, logo, gruppo, numero, user agent
  (`#EXTVLCOPT:http-user-agent`). Canali con lo stesso id, nome e numero diventano un canale solo
  con più indirizzi. I canali senza numero, o con un numero già usato, prendono i numeri liberi
  dopo il più alto.
- La guida si scarica **in streaming** (`fetch` + `ReadableStream`): se il file è gzip lo decomprime
  `lib/pako_inflate.min.js` ([pako](https://github.com/nodeca/pako) 1.0.11, licenza MIT) un pezzo
  alla volta. `XmltvReader` tiene solo i programmi dei canali della playlist, dalle 3 ore prima
  alle 30 ore dopo, così anche guide di decine di MB non riempiono la memoria del TV.
  Se l'id della guida non corrisponde a quello della playlist, il canale si abbina per nome.
- Copie salvate (`localStorage`): l'elenco dei canali per 12 ore, la guida delle prossime 18 ore
  (se sta sotto 1,8 MB). La guida si riscarica ogni 6 ore, o prima se finisce entro 4 ore.
- La diretta usa lo stesso player di film e serie in "modalità live" (`js/player/live.js`):
  niente barra di avanzamento né salvataggio del punto, banner e zapping al loro posto.

`npm run test:tv` prova i parser su esempi (tag spezzati tra due pezzi, fusi orari, entità XML,
canali doppi).
