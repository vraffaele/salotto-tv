# TV in diretta

La sezione **TV** della Home mostra i canali in diretta di una **playlist M3U**, con il programma
in onda preso da una **guida XMLTV** (EPG). Il video passa dal player hardware del TV (AVPlay),
come film e serie, quindi funzionano i flussi **HLS** (`.m3u8`) e gli altri formati che AVPlay apre.

## La tua lista di canali

**Salotto non include né consiglia liste di canali.** La sezione TV resta vuota finché non aggiungi
una tua playlist M3U/M3U8 e, se vuoi, una guida XMLTV (compressa `.gz` o no).

Si aggiunge in **Impostazioni → TV in diretta**, oppure col **+** nella sezione TV:

1. **Dal telefono** (consigliato): inquadra il QR. Si apre una pagina di [ntfy.sh](https://ntfy.sh);
   incolla l'indirizzo della playlist e premi invio. Puoi mandare nello stesso messaggio anche
   l'indirizzo della guida: si riconosce perché contiene `.xml`, `xmltv` o `epg`. Il TV lo riceve
   entro pochi secondi e carica i canali.
2. **Col telecomando**: scrivi gli indirizzi nei due campi e premi *Salva*.

Se non scegli una guida, Salotto usa quella indicata dalla playlist stessa (`x-tvg-url` nella prima riga),
quando ce n'è una sola. *Togli la playlist* svuota la sezione TV.

**Il QR e ntfy.sh.** Salotto non ha un server suo. Per far arrivare il testo dal telefono al TV usa ntfy.sh,
un servizio pubblico e gratuito di messaggi: il TV sceglie un nome a caso (`salotto-` + 12 caratteri)
e legge solo i messaggi arrivati dopo l'apertura del pannello. Chi conosce quel nome può leggerlo,
quindi va bene per indirizzi di playlist, non per password. ntfy.sh conserva i messaggi per qualche ora.

**Chi aveva la versione con le liste predefinite** (fino a dicembre 2026) se le ritrova come proprie
dopo l'aggiornamento, purché le avesse già caricate almeno una volta: l'indirizzo viene ripreso dalla copia
salvata sul TV.

Usa solo liste di canali che hai il diritto di guardare.

## Telecomando

Nella **sezione TV** della Home:

| Tasto | Azione |
|---|---|
| Frecce, OK | scegli un canale e guardalo |
| 0–9 | vai al canale con quel numero |
| Rosso | aggiungi o togli dai preferiti |
| P+ / P− | riprendi l'ultimo canale visto |
| Verde, GUIDE | apri la guida a griglia |

Durante la **diretta**:

| Tasto | Azione |
|---|---|
| ▲ ▼ oppure P+ P− | canale successivo / precedente (il banner cambia subito, il canale dopo mezzo secondo) |
| 0–9 | numero del canale (si conferma da solo, o con OK) |
| OK, ◀, CH LIST | elenco dei canali con il programma in onda; ancora ◀ apre la guida a griglia |
| ▶, INFO | mostra o nasconde il banner del programma |
| PRE-CH | torna al canale visto prima |
| Rosso | preferito |
| Verde, GUIDE | guida a griglia, senza fermare il canale |
| Giallo | audio e sottotitoli |
| Indietro | torna da dove eri partito |

Nella **guida a griglia** (canali in verticale, orari in orizzontale):

| Tasto | Azione |
|---|---|
| ▲ ▼ | cambia canale restando allo stesso orario |
| ◀ ▶ | programma precedente / successivo |
| P+ / P− | una pagina di canali alla volta |
| 0–9 | vai alla riga di quel canale |
| OK | in onda, o senza informazioni: apre il canale. Futuro o già finito: mostra i dettagli |
| Verde | torna ad adesso |
| Giallo | vai alla prima serata (21:30) |
| ▶❙❙ | passa da adesso alla prima serata e viceversa, per i telecomandi senza tasti colorati |
| Rosso | preferito |
| Indietro | chiude la guida |

Se un canale non parte, Salotto prova da solo l'eventuale indirizzo di riserva dello stesso canale
(la playlist può elencarne più di uno), e se il segnale cade dopo qualche secondo riprova una volta.

## Come funziona

- `js/core/phonelink.js` (`PhoneLink`) ascolta i messaggi dal telefono e disegna il QR con
  `lib/qrcode.js` ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), licenza MIT).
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
- La guida a griglia (`js/screens/guide.js`, conti in `js/core/epggrid.js`) disegna solo le righe e le ore visibili,
  quindi regge centinaia di canali. Arriva fin dove arriva la guida scaricata: subito dopo l'avvio, con la copia
  salvata, può essere più corta.
- La diretta usa lo stesso player di film e serie in "modalità live" (`js/player/live.js`):
  niente barra di avanzamento né salvataggio del punto, banner e zapping al loro posto.

`npm run test:guide` prova orari e spostamenti della griglia. `npm run test:tv` prova i parser su esempi (tag spezzati tra due pezzi, fusi orari, entità XML,
canali doppi).
