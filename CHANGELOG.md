# Changelog

Tutte le modifiche rilevanti a Salotto sono annotate qui.
Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/)
e il progetto usa il [Semantic Versioning](https://semver.org/lang/it/).

## [Unreleased]

### Aggiunto
- **TV in diretta** nella sezione TV: canali da una playlist M3U con il programma in onda e il
  successivo dalla guida XMLTV (anche `.gz`, letta in streaming e filtrata sui canali della playlist).
  Fonti predefinite: canali italiani gratuiti di Free-TV/IPTV e guida di epgshare01, modificabili
  in *Impostazioni → TV in diretta*.
- Zapping col telecomando: ▲▼ e P+/P−, numeri dei canali, PRE-CH, elenco canali laterale con OK,
  banner con orari e avanzamento del programma, preferiti col tasto rosso, ultimo canale ricordato.
- Se un canale non parte si prova l'indirizzo di riserva; se il segnale cade si riprova una volta.
- `npm run test:tv`: test dei parser M3U e XMLTV, anche in CI.
- Collegamento a Refract (getrefract.app): accesso col codice dalle Impostazioni, episodi delle serie
  segnati come visti a fine visione e punto di ripresa salvato in pausa e all'uscita
  (i film non vengono mai scritti su Refract),
  righe "Up Next" e "Watchlist" in Home.

### Modificato
- Il codice JavaScript è diviso in moduli per area (`core`, `ui`, `player`, `screens`)
  invece di quattro file grandi. Il comportamento dell'app non cambia.
- Il sorgente dell'app è in `src/`; build e installazione passano da `scripts/salotto.ps1`
  (Windows) e `scripts/salotto.sh` (Linux/macOS), che salvano il pacchetto in `dist/`.

### Aggiunto
- Lint con ESLint (sintassi ES5 e blocco delle API assenti su Chromium 56).
- Controlli di coerenza (`npm run check`): versione allineata, script caricati, globali duplicati,
  nessun certificato nel repository.
- CI su GitHub Actions, guide in `docs/`, licenza, template per segnalare bug.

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

