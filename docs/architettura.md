# Architettura

## Vincoli di partenza

- **Motore web**: i Samsung Tizen 2018 hanno Chromium 56. Niente moduli ES, niente bundler:
  l'app è un insieme di script classici caricati in ordine da `index.html`, scritti in ES5
  (più `Promise` e `fetch`, che su Chromium 56 ci sono).
- **Telecomando**: tutta l'interfaccia si usa con frecce, OK e Indietro. Non c'è mouse né touch.
- **Prestazioni**: la GPU del TV regge bene `transform` e `opacity`, male tutto il resto.
  Le animazioni usano solo quelle; l'impostazione "Animazioni complete" si può spegnere sui TV più lenti.
- **Nessun server proprio**: l'app parla direttamente con gli addon Stremio e con le API pubbliche di Stremio.
  Per le sorgenti torrent usa, se l'utente lo imposta, il server di streaming di Stremio su un PC di casa
  (vedi [server-streaming.md](server-streaming.md)).

## Ordine di caricamento

Ogni file dichiara i propri globali con `var`/`function` di primo livello e può usare quelli
dei file caricati prima. I file caricati dopo si possono usare solo dentro funzioni chiamate più tardi
(non durante il caricamento). L'ordine è quello di `src/index.html`. Prima di tutti vengono le librerie esterne in `lib/`,
escluse da ESLint e dai controlli: `pako_inflate.min.js` (decompressione gzip per la guida TV)
e `qrcode.js` (QR disegnati sul TV):

| Cartella | File | Contenuto |
|---|---|---|
| `core/` | `util.js` | `APP_VERSION`, codici dei tasti (`KEY`), `$`, `h`, `removeEl`, formattazione, `toast` |
| | `log.js` | `Log` (log a schermo, visibile da *Impostazioni → Aspetto e info → Log tecnico*), errori globali |
| | `store.js` | `Store`: `localStorage` con prefisso `salotto.` e valori JSON; `Vault`: copia sicura su IndexedDB (token di Refract) |
| | `net.js` | `fetchJSON`, `fetchText`, `postJSON` con timeout |
| | `addons.js` | `Addons`: elenco addon, manifest, URL delle risorse, cataloghi, meta, stream, sottotitoli |
| | `streaming.js` | `StreamServer`: server di streaming sul PC, link per i torrent, ricerca nella rete |
| | `streamfilter.js` | `streamInfo`/`streamTags` (qualità, HDR, codec, audio, lingua dal testo della sorgente), `StreamFilter`: filtri, conteggi, ordinamento, scelte salvate |
| | `quality.js` | `videoQuality`: che cosa dire nell'avviso del player (4K, HDR, Dolby), da video, traccia audio in uso e descrizione della sorgente |
| | `autopick.js` | `AutoPick`: punteggio e scelta della sorgente migliore, con i pesi e il perché della scelta |
| | `account.js` | `Account`: login, accesso col telefono (link.stremio.com), sincronizzazione addon |
| | `people.js` | `People`: persone di questo TV, chi è seduto sul divano, chiavi dei dati di persone e gruppi |
| | `look.js` | `Look`: che cosa si può scegliere per il personaggio di una persona, controllo e combinazioni a caso |
| | `library.js` | `Library`: libreria e punti di visione dell'account Stremio, in sola lettura |
| | `progress.js` | `Progress`: punto di visione per video e "Continua a guardare" |
| | `searchhistory.js` | `SearchHistory`: ultime 8 ricerche, senza doppioni |
| | `seen.js` | `Seen`: elenco dei visti (guardati o segnati a mano) e prossimo episodio da proporre |
| | `refract.js` | `Refract`: accesso col codice a getrefract.app, "visto" a fine visione e coda di quelli segnati a mano (mai i film), punto di ripresa, righe Up Next e Watchlist |
| | `together.js` | `Together`: chi aspettare prima di andare avanti ("Aspettami"), chi segue una serie per conto suo, chi è rimasto indietro |
| | `media.js` | immagini di fallback (MetaHub), orologio, lingue |
| | `livetv.js` | `LiveTV`: playlist M3U, guida XMLTV in streaming, preferiti e ultimo canale ([dettagli](tv-in-diretta.md)) |
| | `epggrid.js` | `EpgGrid`: conti della guida a griglia (caselle, orari, spostamenti), senza disegno |
| | `phonelink.js` | `PhoneLink`: testo mandato dal telefono al TV tramite ntfy.sh (indirizzi della playlist) |
| | `providers.js` | `Services`: servizi in abbonamento scelti, disponibilità in Italia da TMDB `/watch/providers`, ricerca e apertura dell'app del TV (`tizen.application`) |
| | `tonight.js` | `Tonight`: tempi e generi di "Stasera cosa guardo?", ricerca su TMDB `/discover`, titoli da non riproporre |
| | `related.js` | `Related`: saga e titoli simili della scheda da TMDB, id TMDB dei titoli visti per riconoscerli |
| `ui/` | `nav.js` | `Nav`: navigazione spaziale tra gli elementi `.focusable`, scorrimento delle righe |
| | `lazy.js` | `Lazy`: immagini caricate quando stanno per entrare nello schermo, con indirizzo di riserva in HTTP |
| | `components.js` | righe, card, bottoni, pill |
| | `setkit.js` | `SetKit`: righe, interruttori, scelte, campi e schede di stato delle Impostazioni |
| | `sofaart.js` | `SofaArt`: disegni a strati delle persone (corpo, viso, capelli, occhiali, accessorio) e del divano piccolo della Home |
| | `mood.js` | `Mood`: i colori di chi è seduto, mescolati nello sfondo della Home e del divano |
| | `waitcard.js` | `WaitCard`: la domanda "Aspettare Anna?" |
| | `trailer.js` | `Trailer`: popup con il trailer di YouTube sopra la scheda. Il player sta in una pagina su GitHub Pages (ramo `gh-pages`, un solo file), perché YouTube rifiuta le app aperte da `file://` |
| | `dropdown.js` | `Dropdown`: menu a tendina col telecomando (usato dai filtri delle sorgenti) |
| `player/` | `html5-fallback.js` | `Html5AV`: stessa interfaccia di AVPlay basata su `<video>`, per il browser del PC |
| | `subtitles.js` | parser SRT/VTT, pulizia del testo, ordine delle lingue |
| | `substyle.js` | `SubStyle`: aspetto dei sottotitoli (dimensione, colore, sfondo, posizione), per il player e l'anteprima nelle Impostazioni |
| | `player.js` | `Player`: AVPlay, tracce audio e sottotitoli, OSD, avviso con le qualità del video, prossimo episodio |
| | `live.js` | `Live`: diretta TV nel player (zapping, numeri, banner, elenco canali) |
| `screens/` | `router.js` | `Screens`: pila delle schermate (`push`, `back`), uscita, splash |
| | `common.js` | utilità condivise, sfondo `Hero` |
| | `home.js` … `settings.js` | una schermata per file, registrata con `Screens.register(nome, {...})` |
| | `sofa.js` | "Chi c'è sul divano?" e la scheda di una persona (nome e personaggio) |
| | `autoplay.js` | `AutoPlay`: "Guarda ora" senza elenco: sceglie, prova, passa alla sorgente successiva |
| | `tonight.js` | "Stasera cosa guardo?": due domande e tre proposte a tutto schermo |
| | `settings-panels.js` | `SetPanels`: le categorie delle Impostazioni; per aggiungerne una basta una voce nell'elenco |
| | `tv.js` | `TvGuide`: la sezione TV della Home (righe di canali, "in onda ora") |
| | `guide.js` | `Guide`: guida TV a griglia, sopra la sezione TV o la diretta; disegna solo le righe visibili |
| | `main.js` | gestione dei tasti e avvio |

`npm run check` verifica che ogni file sia caricato da `index.html` e che nessun globale sia
dichiarato due volte; ESLint conosce i globali degli altri file leggendoli dal sorgente.

## Schermate

Ogni schermata è un oggetto registrato con `Screens.register('nome', { show, hide, resume, leave, onKey… })`
e corrisponde a un `<div id="screen-nome">` in `index.html`. `Screens.push(nome, parametri)` la apre,
`Screens.back()` torna alla precedente e ripristina il fuoco dov'era.

## Protocollo addon

Salotto implementa il lato client del protocollo pubblico degli addon Stremio:

1. legge il `manifest.json` di ogni addon (risorse, tipi, prefissi degli id, cataloghi);
2. per ogni richiesta sceglie solo gli addon che dichiarano di supportarla (`Addons.supports`);
3. chiede `catalog`, `meta`, `stream` e `subtitles` con URL del tipo
   `<base>/<risorsa>/<tipo>/<id>[/<extra>].json`.

Cinemeta è sempre presente come fonte di schede; se al primo avvio la rete non risponde
si usa una copia minima del suo manifest.

## Dati salvati sul TV

Tutto in `localStorage`, con prefisso `salotto.`:

| Chiave | Contenuto |
|---|---|
| `addons` | addon installati (URL e manifest) |
| `authKey`, `user` | sessione dell'account Stremio |
| `people`, `sofa` | persone (`id`, `name`, `color`, `look`, al massimo 5; `look` sono solo le scelte del personaggio, vedi `Look`, e manca a chi non le ha mai fatte) e id di chi è seduto. Gli id non cambiano mai: `p1` è la prima persona, gli altri sono casuali |
| `progress`, `progress.<gruppo>` | punto di visione per video, un elenco per gruppo (massimo 400 voci ciascuno). Il gruppo sono gli id seduti, in ordine e uniti da `+`; la prima persona da sola usa `progress`, dove i dati erano già prima delle persone |
| `library` | copia compatta della libreria di Stremio (massimo 1000 voci). Resta separata da `progress`: per ogni titolo vale il punto più recente dei due |
| `library.hidden` | titoli di Stremio tolti da "Continua a guardare" su questo TV, per gruppo |
| `stremio.person`, `refract.person` | di chi sono gli account. I punti di Stremio compaiono quando quella persona è seduta, da sola o con altri; Refract segna gli episodi solo quando è seduta la sua |
| `searches` | ultime ricerche, dalla più recente (massimo 8) |
| `seen` | visti: `{ <persona>: { <id titolo>: { <stagione:episodio>: <data in secondi> } } }`, chiave vuota per i film. Si segna a tutti i presenti; per il gruppo un episodio è visto quando l'hanno visto tutti |
| `refract.tokens` | accesso a Refract; ce n'è una copia in IndexedDB (`Vault`), perché il refresh token cambia a ogni rinnovo e `localStorage` arriva sul disco in ritardo |
| `refract.queue` | episodi segnati a mano ancora da mandare a Refract |
| `refract.seen` | copia degli episodi visti su Refract, aggiornata con i soli cambiamenti |
| `refract.error` | perché l'ultimo invio a Refract non è riuscito |
| `lang`, `autoNext`, `lite` | impostazioni |
| `subStyle` | aspetto dei sottotitoli: `size`, `color`, `bg`, `pos` |
| `autoSource`, `autoProfile` | scelta automatica della sorgente: accesa, e cosa preferire (`balanced`/`quality`/`light`) |
| `lastStream.<id>` | ultima sorgente usata per un titolo; `manual` se scelta a mano |
| `tv.playlist`, `tv.epg` | indirizzi della playlist e della guida TV |
| `tv.cache`, `tv.epgCache` | copie di canali e guida |
| `tv.fav`, `tv.last`, `tv.prev` | preferiti, ultimo canale e quello prima |
| `tonight.last`, `tonight.recent`, `tonight.dismissed` | ultime risposte, titoli proposti di recente e segnati "già visto" in "Stasera cosa guardo?". I "già visto" sono per persona: `tonight.dismissed.<persona>`, senza suffisso per `p1` |
| `tmdbIds` | id TMDB dei titoli visti o aperti, `{ <id IMDb>: "movie:123" }`, vuoto se TMDB non li conosce |
| `streamServer`, `torrentMode` | indirizzo del server di streaming e modo di riproduzione dei torrent (`direct`/`hls`) |

Con un **ospite** sul divano la cronologia (le chiavi in `Store.HISTORY`: progressi, visti, ricerche, ultime sorgenti, id TMDB,
"Stasera cosa guardo?", ultimo canale) si scrive solo in memoria, in `Store.guest`, e sparisce quando si alza o l'app si chiude.
Chi salva dati nuovi che raccontano cosa si è guardato deve aggiungere la chiave a quell'elenco.

Le chiavi e l'id dell'app in `config.xml` (`SaLoTtOtv1.Salotto`) non vanno cambiati alla leggera:
un id diverso è un'altra app per il TV, che riparte senza dati.
