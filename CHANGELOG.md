# Changelog

Tutte le modifiche rilevanti a Salotto sono annotate qui.
Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/)
e il progetto usa il [Semantic Versioning](https://semver.org/lang/it/).

## [Unreleased]

## [0.8.0] - 2026-12-31

### Aggiunto
- **Saghe e titoli simili**: in fondo alla scheda di un film ci sono tutti i capitoli della sua saga, in ordine di uscita e con
  quello aperto segnato "Sei qui"; sotto, per film e serie, i titoli simili. OK apre la scheda, Indietro torna a quella di prima
  nello stesso punto. La spunta indica i film visti da tutti i presenti, i pallini chi li ha già visti se manca qualcuno,
  "Iniziata" le serie. Serve la chiave TMDB di "Stasera cosa guardo?". Test: `npm run test:related`.
- **Qualità del video**: quando parte un film o un episodio in 4K, HDR, HDR10+, Dolby Digital, Dolby Digital+ o Dolby Atmos,
  in alto a destra compaiono per qualche secondo delle targhette che lo dicono. 4K e tipo di audio si leggono dal video e dalla traccia
  che si sta ascoltando; HDR e Atmos dalla descrizione della sorgente, perché il TV non li indica. Test: `npm run test:quality`.
- **Trailer**: nella scheda di film e serie il pulsante *Trailer* apre il video di YouTube in un popup, senza uscire da Salotto.
  **OK** mette in pausa, **Indietro** chiude. Se il video non parte, il popup dice il perché.

## [0.7.0] - 2026-12-31

### Aggiunto
- **Chi c'è sul divano?** Nella Home c'è un piccolo divano con chi sta guardando: si apre col tasto VERDE
  (nella sezione TV il VERDE apre ancora la guida). Si possono aggiungere fino a 5 persone, con nome e colore.
  Gli episodi e i film visti sono di ogni persona seduta, "Continua a guardare" è di chi guarda insieme;
  insieme si riparte da dove è arrivato chi è più indietro. Quello che c'era già resta alla prima persona.
  "Stasera cosa guardo?" esclude i titoli visti da almeno uno dei presenti.
  Refract segna gli episodi, e mostra le sue righe, solo quando è seduta la persona a cui è collegato; anche i punti di Stremio
  compaiono solo quando c'è la persona dell'account. Con più persone si sceglie di chi sono nelle Impostazioni.
  Test: `npm run test:people`.
- **Ospite sul divano**: finché è seduto non resta nulla nella cronologia (punti di ripresa, visti, ricerche, ultimo canale) e
  Refract non segna niente. Da solo parte da un "Continua a guardare" vuoto. Se Salotto si chiude, l'ospite se ne va.
- **Aspettami**: se una serie si guarda insieme e manca qualcuno, prima di un episodio che non ha visto Salotto chiede se aspettare,
  guardare lo stesso (vale per tutta la serata) o rivedere un episodio già visto. Passando all'episodio successivo
  chiede conferma, una volta sola. Se invece un'altra persona segue la serie per conto suo c'è solo un pallino del suo colore:
  in "Continua a guardare" e, nella scheda, sugli episodi che ha visto, con l'ultimo a cui è arrivata.
- **Recupero**: nella scheda di una serie si vede quali episodi mancano a chi, tra i presenti, è rimasto indietro.
- **Atmosfera**: con più persone, i colori di chi è seduto si mescolano nello sfondo della Home. Senza "Animazioni complete" resta fermo.
- **Personaggi**: ogni persona del divano ha un personaggio da personalizzare con ▲▼ e ◀▶: colore, pelle, capelli, barba o baffi,
  occhiali e accessorio. *Sorprendimi* ne crea uno a caso, e chi si aggiunge ne trova già uno pronto. Si riconosce anche nel divano piccolo della Home.

### Modificato
- **Home più ordinata**: in alto restano le sezioni e, a destra, solo le icone di Cerca, Impostazioni e PC spento, con il nome su quella a fuoco.
  In basso c'è una barra sempre in vista: a sinistra chi è sul divano (tasto VERDE), a destra "Stasera cosa guardo?" (tasto GIALLO)
  o, nella sezione TV, la *Guida TV* (tasto VERDE). Si usa solo con i tasti colorati: le frecce non ci passano.

## [0.6.0] - 2026-12-30

### Aggiunto
- **Libreria di Stremio**: nella Home c'è la riga *La mia libreria*, e quello che hai iniziato su telefono o PC compare in
  "Continua a guardare" e riparte dallo stesso punto. Se un titolo è iniziato anche sul TV vale il punto più recente.
  Salotto legge soltanto: sull'account Stremio non scrive niente. Test: `npm run test:library`.
- **Guida TV a griglia**: canali in verticale e orari in orizzontale, con la linea su "adesso". Si apre col tasto VERDE o da
  *Guida TV* nella sezione TV, e durante la diretta anche premendo due volte ◀, senza fermare il canale. **OK** apre il canale
  in onda o i dettagli di un programma futuro; VERDE torna ad adesso, GIALLO salta alla prima serata (▶❙❙ fa entrambe le cose).
  Test: `npm run test:guide`.

### Modificato
- In diretta il tasto VERDE apre la guida; audio e sottotitoli restano sul GIALLO.
- README più corto e aggiornato; la guida completa all'installazione ora è in `docs/installazione.md`.
- Un titolo già in "Continua a guardare" non si ripete più nelle righe di Refract.

## [0.5.0] - 2026-12-30

### Aggiunto
- **Cronologia delle ricerche**: in *Cerca*, col campo vuoto, compaiono sotto la tastiera (ora più compatta) le ultime 8 ricerche. **OK** ne rifà una,
  il tasto **ROSSO** la toglie, *Cancella tutto* svuota l'elenco. Una ricerca si salva quando si apre un suo
  risultato e resta solo sul TV. Test: `npm run test:search`.
- **Segnare a mano film ed episodi come visti o non visti**: nella scheda di un film c'è *Segna come visto*;
  nelle serie il tasto ROSSO su un episodio (o su una stagione) segna quello, tutti fino a quello o tutta la stagione.
  *Guarda* propone l'episodio giusto, "Continua a guardare" si aggiorna senza cambiare ordine
  e "Stasera cosa guardo?" non propone i titoli segnati. Le spunte già presenti restano.
  Con Refract collegato gli episodi vengono segnati (o tolti) anche lì, uno alla volta; se non risponde la spunta
  resta sul TV e si riprova al prossimo avvio. Per i film non parte nessuna richiesta a Refract.
  Aprendo la scheda di una serie arrivano sul TV gli episodi già visti su Refract (speciali esclusi).
  In *Impostazioni → Refract* si vede se una spunta non è arrivata, e perché.
  Test: `npm run test:seen`.
- **Aspetto dei sottotitoli**: dimensione, colore (bianco o giallo), sfondo semitrasparente e posizione. Si regola in
  *Impostazioni → Riproduzione*, con un'anteprima, o durante un film con **▲ → Aspetto dei sottotitoli**, vedendo subito
  il risultato. Vale per i sottotitoli esterni e per quelli di testo nel file, non per quelli a immagini (PGS).
  Se le righe sono troppe il testo si rimpicciolisce, così non esce dallo schermo.

### Corretto
- Refract non dovrebbe più scollegarsi quando si aggiorna l'app: l'accesso viene salvato subito anche in una copia sicura,
  perché il TV poteva chiudere Salotto prima di averlo scritto sul disco.
- La ricerca mostra sempre anche i risultati di Cinemeta, dopo quelli degli altri addon e senza ripetere gli stessi titoli.
  Prima mancavano se un altro addon aveva la sua ricerca.
- Un addon lento non tiene più lontani i risultati degli altri: la sua riga compare quando risponde.
- Menu ▲ del player: la voce su cui ti trovi ora si legge bene (prima era scura su fondo scuro).
- Sottotitoli nel file: le parole a cavallo di due righe non restano più attaccate.
- Sottotitoli nel file: se il TV non accetta subito la lingua scelta, Salotto riprova invece di mostrarne un'altra;
  se proprio non ci riesce, passa a quelli esterni.

### Modificato
- Elenco dei sottotitoli: prima la tua lingua, poi l'inglese, poi le altre in ordine alfabetico (una voce per lingua),
  con il nome per esteso al posto della sigla.
- Pulizia interna del codice, senza cambiamenti per chi usa l'app: tolte parti inutilizzate e riunite quelle ripetute.

## [0.4.0] - 2026-12-23

### Aggiunto
- **Scelta automatica della sorgente**: "Guarda ora" fa partire da sola la sorgente migliore, senza passare dall'elenco.
  Un punteggio calcolato sul TV pesa risoluzione, lingua, HDR, Mbit/s (dimensione / durata) e seeder: preferisce
  4K e 1080p che partono in fretta, e usa il 720p solo se il resto manca o andrebbe male. Rispetta i filtri attivi.
  Per partire prima cerca le sorgenti già dalla scheda e prova insieme le tre migliori: vince la prima che manda dati.
  Se una sorgente non parte passa alla successiva, dallo stesso punto; se il video si ferma spesso il tasto ROSSO
  passa a una più leggera. *Scegli la sorgente* nella scheda (o Indietro dal video) apre l'elenco, dove la migliore
  è segnata come "Consigliata" e c'è l'ordine *Consigliate prima*. Quello che si sceglie a mano vale anche per
  gli episodi dopo. Si regola in *Impostazioni → Riproduzione*. Test: `npm run test:auto`.
- **Stasera cosa guardo?** (in alto nella Home, o tasto GIALLO): scegli quanto tempo hai e il genere, e Salotto
  propone tre titoli a tutto schermo con l'orario in cui finiscono, prima quelli inclusi nei tuoi abbonamenti.
  Il tasto ROSSO segna "già visto" e ne propone un altro. Usa la chiave TMDB di *Impostazioni → Abbonamenti*.
- Il tasto **ROSSO** annulla il caricamento di un torrent e lascia sulla lista delle sorgenti.
- **TV in diretta** nella sezione TV: canali da una playlist M3U con il programma in onda e il
  successivo dalla guida XMLTV (anche `.gz`, letta in streaming e filtrata sui canali della playlist).
  Salotto non include liste di canali: ognuno aggiunge la propria in *Impostazioni → TV in diretta*
  (o col **+** nella sezione TV), anche **dal telefono**: un QR apre una pagina dove incollare gli indirizzi,
  che arrivano al TV tramite ntfy.sh. Se non si sceglie una guida si usa quella indicata dalla playlist
  (`x-tvg-url`). Chi aveva già caricato le vecchie liste predefinite se le ritrova come proprie.
- Zapping col telecomando: ▲▼ e P+/P−, numeri dei canali, PRE-CH, elenco canali laterale con OK,
  banner con orari e avanzamento del programma, preferiti col tasto rosso, ultimo canale ricordato.
- Se un canale non parte si prova l'indirizzo di riserva; se il segnale cade si riprova una volta.
- `npm run test:tv`: test dei parser M3U e XMLTV, anche in CI.
- Collegamento a Refract (getrefract.app): accesso col codice dalle Impostazioni, episodi delle serie
  segnati come visti a fine visione e punto di ripresa salvato in pausa e all'uscita
  (i film non vengono mai scritti su Refract),
  righe "Up Next" e "Watchlist" in Home.
- Filtro sorgenti **Per questo TV**, attivo di base: *Solo compatibili* nasconde AV1, audio solo DTS/TrueHD
  e "solo Dolby Vision"; *Compatibili e leggeri* toglie anche remux e file oltre 30 GB.
  Il 4K HEVC con HDR10/HDR10+ resta. "Tutte" mostra di nuovo ogni sorgente.
- **Guarda su Netflix / Prime Video / …**: in *Impostazioni → Abbonamenti* si sceglie cosa si paga
  e si inserisce una chiave API di TMDB (gratuita). Se il titolo è su uno di quei servizi in Italia, nella scheda
  compare per primo "Guarda su …", che apre l'app del TV. Con una chiave di Streaming Availability
  (piano gratuito) Salotto prova anche ad aprire direttamente il titolo (Netflix, Prime Video; sperimentale,
  si può spegnere); se l'app rifiuta, apre solo l'app.
  Nuovi permessi Tizen: `application.launch` e `application.info`.
- **Schermata "PC spento"**: all'avvio e prima di far partire un torrent l'app controlla (in 3 s) se il server
  di streaming sul PC risponde. Se il PC è spento compare una schermata con *Riprova* e *Sfoglia il catalogo*;
  nella Home resta la pillola "PC spento" e le sorgenti torrent sono segnate. Il catalogo e i link diretti
  funzionano come sempre. L'app riprova da sola ogni 20 s e, appena il PC risponde, lo dice e fa partire
  la sorgente scelta.
- **Filtri delle sorgenti**: sopra l'elenco una barra con *Fonte* (addon), *Qualità* (4K/1080p/720p/SD),
  *Colore* (HDR/SDR, senza solo Dolby Vision), *Codec* (HEVC/H.264, senza AV1), *Audio* (Atmos, Dolby, senza DTS),
  *Lingua* (italiano/altre), *Tipo* (diretto/torrent) e *Ordina* (qualità migliore, più grandi, più leggere).
  Ogni menu mostra quante sorgenti restano; i gruppi che non servono per quel titolo si nascondono.
  Le scelte restano memorizzate tra un titolo e l'altro; *Azzera filtri* o il tasto ROSSO le tolgono.
- **Server di streaming**: con Stremio aperto su un PC di casa, le sorgenti torrent diventano riproducibili.
  In *Impostazioni → Server di streaming* si scrive l'IP del PC o lo si cerca nella rete, con verifica;
  modo "Compatibile" (sperimentale) che fa convertire il video in HLS dal PC.
  I tracker indicati dall'addon vengono passati al server (i peer arrivano prima) e, se l'addon non
  dice quale file usare, il server sceglie quello dell'episodio giusto anche nei torrent con la stagione intera.
- Lint con ESLint (sintassi ES5 e blocco delle API assenti su Chromium 56).
- Controlli di coerenza (`npm run check`): versione allineata, script caricati, globali duplicati,
  nessun certificato nel repository.
- CI su GitHub Actions, guide in `docs/`, licenza, template per segnalare bug.

### Modificato
- README riscritto per chi parte da zero: installazione su Windows passo per passo con una verifica a ogni passo,
  primo avvio, telecomando e soluzioni ai problemi. `docs/installazione.md` ora copre Linux, macOS e opzioni avanzate.
- **Impostazioni riprogettate**: otto categorie a sinistra, ognuna col suo stato (PC acceso, collegato, addon
  installati…), e a destra solo le voci di quella scelta. Interruttori, menu a tendina, e un secondo OK
  prima di scollegare o rimuovere qualcosa.
- Il codice JavaScript è diviso in moduli per area (`core`, `ui`, `player`, `screens`)
  invece di quattro file grandi. Il comportamento dell'app non cambia.
- Il sorgente dell'app è in `src/`; build e installazione passano da `scripts/salotto.ps1`
  (Windows) e `scripts/salotto.sh` (Linux/macOS), che salvano il pacchetto in `dist/`.

### Corretto
- **TV senza rete**: se è il TV a perdere la connessione, la schermata non dice più "PC spento" ma
  "Il TV non è connesso" (pillola "TV senza rete") e non cerca il PC nella rete. Appena la rete del TV torna
  l'app se ne accorge (eventi di rete del TV) e ricontrolla subito il PC.
- **"PC spento" con il PC acceso**: se il PC riceve dal router un indirizzo diverso, l'app non lo cercava più
  e restava su "PC spento". Ora, quando l'indirizzo salvato non risponde, cerca da sola il PC nella rete di casa
  (anche premendo *Riprova*) e, se lo trova a un altro indirizzo, lo salva e lo dice.
- Un torrent che si interrompe non segna più il PC come spento: prima viene verificato.
- **"PC spento" a intermittenza**: le richieste al PC (controllo, statistiche del torrent, /create, /remove) usavano
  `fetch`, che su Chromium 56 non si può interrompere: allo scadere del tempo la connessione restava aperta e,
  con il limite di 6 connessioni per indirizzo, quelle appese bloccavano i controlli successivi. Ora usano XHR
  e vengono chiuse davvero; le statistiche partono una alla volta. Un solo controllo fallito non basta più:
  prima di dire "spento" se ne fa un secondo. Il log (tasto BLU) dice perché è fallito e com'è la rete del TV.
- **"Cerca nella rete" non partiva sul TV** ("non riesco a leggere l'indirizzo IP del TV"): l'IP del TV ora si legge
  anche con l'API Tizen (rete cablata e Wi-Fi) e, se non si riesce, si cerca nella rete del PC salvato
  (o in 192.168.1.x e 192.168.0.x). Il PC salvato si prova per primo.
- Sottotitoli esterni attivati per errore su un video con l'audio già nella lingua preferita, dopo un canale
  o un film che non l'aveva. Test: `npm run test:player`.
- **Tastiera invisibile nella ricerca**: si vedeva solo la lettera selezionata. Un pezzo di stile rimasto orfano
  faceva scartare al browser la regola che posiziona la tastiera, che finiva dietro lo sfondo.
  `npm run check` ora segnala graffe spaiate e dichiarazioni fuori posto nel CSS.
- TV in diretta: "Aggiorna canali e guida ora" diceva "Canali aggiornati" anche quando la playlist non si scaricava.
  Ora aspetta l'esito; se non riesce lo dice e restano i canali di prima.
- Pallino chiaro fisso al centro dello schermo durante i video: era il segnaposto "plugin non disponibile"
  che Chromium disegna sull'elemento `<object>` di AVPlay. Ora l'elemento è invisibile.
- **Impostazioni bloccate sul server di streaming**: il tasto ▼ rimbalzava tra il campo dell'indirizzo e
  "Cerca nella rete" e non si arrivava alle voci sotto. La memoria della posizione vale ora solo sulla stessa riga.
- **Video nero sul TV**: lo sfondo di `<html>` copriva il video di AVPlay (si sentiva solo l'audio).
  Durante la riproduzione ora tutta la pagina è trasparente.
- Player: punto di ripresa e scelta della traccia audio dopo `play()`, uno alla volta
  (prima davano `PLAYER_ERROR_INVALID_STATE`); il log riporta la traccia video.
- Locandine e anteprime degli episodi che sul TV non comparivano mai: su Chromium 56
  `IntersectionObserver` non ha `isIntersecting`, quindi le immagini non partivano.
  Ora si usa `intersectionRatio`, e ESLint blocca `isIntersecting`.
- Se un'immagine HTTPS non risponde, riprova in HTTP; il primo errore di ogni sito
  finisce nel log tecnico (tasto BLU).

## [0.3.0] - 2026-12-20

### Aggiunto
- Sezioni **Home / Film / Serie / TV** nella barra in alto, ognuna con i propri cataloghi.
- **Accesso col telefono**: codice e QR da link.stremio.com, senza scrivere la password sul TV.
- Ricerca con tastiera interna (niente tastiera Samsung) e suggerimenti prima di scrivere.

### Modificato
- I cataloghi restano in cache per 20 minuti: tornare alla Home è immediato.
- La linea sotto la sezione attiva si riallinea quando i font finiscono di caricare.
- Lo scorrimento orizzontale delle righe rispetta il margine reale della riga.

## [0.2.0] - 2026-12-20

### Aggiunto
- Nuova grafica: sfondo a tutto schermo con dissolvenza, loghi dei titoli, splash animata,
  font Outfit e Inter.
- Scheda con effetto Ken Burns, pill IMDb, cast e regia, episodi in orizzontale con anteprime.
- Etichette colorate sulle sorgenti (4K, HDR, Dolby Vision, HEVC, Atmos, dimensione, lingua).
- Player: orario di fine, tempo mancante, schermata "Stai guardando" in pausa,
  prossimo episodio automatico con conto alla rovescia.
- Cinemeta sempre attivo come fonte di schede, stagioni ed episodi.
- Impostazione "Effetti grafici: Leggeri".

## [0.1.0]

### Aggiunto
- Prima versione: Home con "Continua a guardare", ricerca, scheda film/serie, sorgenti da tutti
  gli addon in parallelo, player AVPlay con audio e sottotitoli, lingua preferita,
  importazione degli addon dall'account Stremio.

