# Salotto

**Salotto è un'app per TV Samsung che riunisce film, serie e canali in diretta in un'unica schermata,
da usare solo col telecomando.** Si collega al tuo account [Stremio](https://www.stremio.com) e funziona anche sui
TV del 2018, dove l'app ufficiale di Stremio non c'è. Niente pubblicità, niente tracciamento.

> *English summary:* Salotto is a lightweight Stremio-addon client for 2018 Samsung Tizen TVs
> (Tizen 4.0 / Chromium 56). It speaks the public Stremio addon protocol, plays streams through the
> TV's hardware AVPlay decoder and is built for remote-control navigation. The UI and docs are in Italian.

**Dove vuoi andare?**

- [Cosa fa, e cosa non fa](#cosa-fa-e-cosa-non-fa)
- [Installarla sul TV, passo per passo](#installazione-passo-per-passo) ← *parti da qui se non l'hai mai fatto*
- [Primo avvio](#primo-avvio)
- [Usarla col telecomando](#usarla-col-telecomando)
- [Aggiungere le funzioni facoltative](#funzioni-facoltative)
- [Aggiornarla](#aggiornare-salotto)
- [Qualcosa non funziona](#qualcosa-non-funziona)
- [Per chi sviluppa](#sviluppo)

---

## Cosa fa, e cosa non fa

**Salotto non contiene film né serie.** È un telecomando intelligente per le fonti che hai già. Appena installata:

| Cosa | Funziona subito? |
|---|---|
| Sfogliare e cercare film e serie, con trame e locandine | ✅ Sì |
| Vedere un film o un episodio dentro Salotto | ➕ Serve almeno un addon che fornisca i video, nel tuo account Stremio |
| "Guarda su Netflix", Prime Video, Disney+… (apre l'app del TV) | ➕ Serve l'abbonamento, e una chiave gratuita ([come si fa](#guarda-su-netflix-prime-video-e-gli-altri)) |
| "Stasera cosa guardo?": tre proposte in base a tempo e genere | ➕ Serve la stessa chiave gratuita |
| Sorgenti torrent | ➕ Serve un PC acceso in casa ([come si fa](#sorgenti-torrent)) |
| Segnare da solo gli episodi visti | ➕ Serve un account Refract ([come si fa](#refract)) |
| Canali in diretta, con la guida dei programmi | ➕ Serve una tua playlist M3U ([come si fa](#canali-in-diretta)) |

In più: riprende da dove eri rimasto, sceglie da sola la sorgente migliore, passa all'episodio successivo,
gestisce audio e sottotitoli.

Salotto non consiglia addon di contenuti: usa solo fonti che hai il diritto di guardare.

**Quali TV?** È provata su un **Samsung QE65Q6FNA** del 2018. Dovrebbe funzionare sui Samsung dal 2018 in poi,
ma non è stata provata su altri modelli. Non funziona su TV di altre marche.

**Limiti di quel TV:** i Samsung 2018 non leggono l'audio **DTS** né i video solo **Dolby Vision**.
Salotto di base nasconde le sorgenti che il TV non può riprodurre.

---

## Installazione passo per passo

Salotto non si trova nel negozio di app del TV: la si installa da un PC. **La preparazione si fa una volta sola.**
Fai i passi nell'ordine, e passa al successivo solo quando vedi quello che c'è scritto accanto a ✅.

Questa guida è per **Windows**. Con Linux o macOS leggi [docs/installazione.md](docs/installazione.md).

### Prima di iniziare

Controlla di avere:

- [ ] un **PC Windows** con almeno 6 GB liberi
- [ ] il **TV Samsung** acceso e il suo telecomando
- [ ] PC e TV collegati **allo stesso router** (il Wi-Fi va benissimo, ma non la rete "ospiti")
- [ ] un **account Samsung** con la password a portata di mano. Se non ce l'hai, crealo su [account.samsung.com](https://account.samsung.com)
- [ ] un foglio per segnare due indirizzi e una password

### Passo 1: segna i due indirizzi

Ogni apparecchio in casa ha un "indirizzo IP": quattro numeri separati da punti, come `192.168.1.20`.
Te ne servono due. **Quelli in questa guida sono esempi: usa i tuoi.**

**Indirizzo del PC**

1. Premi il tasto **Windows**, scrivi `cmd` e premi **Invio**. Si apre una finestra nera.
2. Scrivi `ipconfig` e premi **Invio**.
3. Cerca la riga **Indirizzo IPv4** e segna il numero. Se ce n'è più di una, prendi quella sotto il nome della
   tua rete (*Wi-Fi* oppure *Ethernet*) che ha un numero anche alla riga *Gateway predefinito*.

**Indirizzo del TV**

1. Sul TV apri **Impostazioni → Generali → Rete → Stato della rete → Impostazioni IP**.
2. Segna il numero alla voce **Indirizzo IP**.

✅ *Hai due indirizzi diversi, che di solito cominciano con gli stessi tre numeri (per esempio `192.168.1.20` e `192.168.1.50`).*

### Passo 2: attiva la modalità sviluppatore sul TV

Serve a dire al TV: "accetta le app che arrivano da questo PC".

1. Premi **Home** sul telecomando e apri **App**, la schermata con tutte le app.
2. Digita **1 2 3 4 5**. Se il telecomando non ha i numeri, premi il tasto **123** per farli comparire sullo schermo.
3. Si apre una finestra. Metti **Developer mode** su **On**.
4. In **Host PC IP** scrivi l'indirizzo **del PC** (non quello del TV!) e premi **OK**.
5. **Riavvia il TV**: tieni premuto il tasto di accensione finché si spegne e si riaccende. Spegnerlo normalmente non basta.

✅ *Riaprendo **App**, in alto c'è scritto **Developer Mode** (o "Develop mode").*

### Passo 3: installa Tizen Studio sul PC

È il programma gratuito di Samsung che serve per mettere app sul TV.

1. Apri la [pagina di Tizen Studio](https://developer.samsung.com/smarttv/develop/tools/tizen-studio.html),
   segui il link per il download e scarica la versione per **Windows** *with IDE installer*.
2. Avvia il file scaricato. **Non cambiare la cartella** proposta, `C:\tizen-studio`: Salotto la cerca lì.
   Se chiede Java (JDK), installalo da [adoptium.net](https://adoptium.net) e riprova.
3. Alla fine lascia la spunta su **Launch the Package Manager** e chiudi. Se il Package Manager non si apre,
   cercalo nel menu Start.
4. Nel **Package Manager** apri la scheda **Extension SDK** e premi **install** accanto a:
   - **TV Extensions** (il numero più alto)
   - **Samsung Certificate Extension** (versione **2.0.74 o più alta**: con le vecchie Samsung non rilascia più certificati)

✅ *Nella scheda Extension SDK entrambe risultano installate.*

> Samsung ha annunciato che Tizen Studio sarà sostituito da un'estensione per Visual Studio Code.
> Un avviso all'avvio che lo dice è normale: per Salotto usa comunque Tizen Studio.

### Passo 4: collega il PC al TV

1. Apri **Tizen Studio** dal menu Start. Se chiede una cartella *workspace*, conferma quella proposta.
2. In alto apri **Tools → Device Manager**.
3. Clicca l'icona **Remote Device Manager**, poi il **+**, e compila:
   - **Name**: `TV`
   - **IP Address**: l'indirizzo **del TV**
   - **Port**: `26101`
4. Conferma, poi accendi l'interruttore **Connection** accanto al TV.

✅ *Il nome del TV (per esempio `QE65Q6FNA`) compare nell'elenco del Device Manager.* Lascia tutto aperto e il TV acceso.

### Passo 5: crea il certificato Samsung

È la "firma" senza la quale il TV rifiuta l'app. È il passo in cui è più facile sbagliare: vai con calma.

1. In Tizen Studio apri **Tools → Certificate Manager**. Se compare una finestra *Migration*, premi **Cancel**.
2. Premi **+**.
3. ⚠️ Scegli **Samsung**, **non** *Tizen*. Poi scegli **TV** e premi **Next**.
4. ⚠️ Come nome del profilo scrivi esattamente **`Salotto`**, con la **S maiuscola** e senza spazi.
5. Scegli **Create a new author certificate**, scrivi un nome qualsiasi e una password. **Segna la password sul foglio.**
6. Accedi col tuo **account Samsung** quando lo chiede.
7. Scegli **Create a new distributor certificate** e lascia *Privilege* su **Public**.
   Nella casella **DUID** deve esserci il codice del TV: se è vuota premi il **+** accanto al TV collegato.
8. Premi **Finish**.

✅ *Nel Certificate Manager c'è un profilo chiamato `Salotto`.*

> Copia in un posto sicuro la cartella `SamsungCertificate`, che trovi nella tua cartella utente di Windows.
> Per aggiornare Salotto serve lo stesso certificato. È personale: non darla a nessuno e non caricarla online.

### Passo 6: dai il permesso al TV

1. Torna nel **Device Manager**.
2. Clicca col **tasto destro** sul nome del TV e scegli **Permit to install applications**.

✅ *Compare un messaggio di conferma, senza errori.* Se salti questo passo, i TV del 2018 rifiutano l'installazione.

### Passo 7: scarica Salotto

1. In cima a questa pagina di GitHub premi il pulsante verde **Code**, poi **Download ZIP**.
   Se la pagina o il file danno errore 404, accedi a GitHub con un account che può vedere il progetto.
2. Apri la cartella **Download**, clicca col **tasto destro** sul file `salotto-tv-main.zip` e scegli **Estrai tutto**.
3. Come destinazione scrivi `C:\Salotto` e premi **Estrai**.

✅ *Aprendo `C:\Salotto` trovi la cartella `salotto-tv-main`, e lì dentro le cartelle `scripts` e `src`.*

> Non lavorare dentro il file ZIP: se non lo estrai, l'installazione non parte.

### Passo 8: installa

1. Controlla che il TV sia **acceso**.
2. Apri `C:\Salotto\salotto-tv-main\scripts` e fai doppio clic su **`install.bat`**
   (Windows può mostrarlo solo come `install`).
3. Se Windows avvisa che ha protetto il PC, premi **Ulteriori informazioni → Esegui comunque**.
   Se chiede solo una conferma, premi **Esegui**.
4. Quando chiede **IP del TV**, scrivi l'indirizzo del TV e premi **Invio**. La prossima volta se lo ricorda.
5. Aspetta senza chiudere la finestra.

✅ *Compare in verde **"Fatto! Trovi Salotto tra le App del TV."*** Se invece vedi una riga rossa che comincia con `[X]`,
cercala in [Qualcosa non funziona](#qualcosa-non-funziona).

Ora puoi spegnere il PC: a Salotto non serve più, salvo che per i torrent e gli aggiornamenti.

---

## Primo avvio

1. Sul TV apri **App** e cerca **Salotto**, di solito in fondo all'elenco.
2. Per provare subito che tutto vada: in alto scegli **Film** o **Serie** e apri una scheda: compaiono trama e locandina.
3. Per usare i tuoi addon, collega Stremio. Se non hai un account, crealo gratis su [stremio.com](https://www.stremio.com). Poi:
   1. in alto a destra scegli l'**ingranaggio** → **Account Stremio**;
   2. inquadra il **codice QR** con la fotocamera del telefono e conferma l'accesso;
   3. aspetta il messaggio "Accesso riuscito".

✅ *Sotto **Account Stremio** c'è la tua email.*

**Aggiungere o togliere addon:** fallo da [web.stremio.com](https://web.stremio.com) su telefono o PC. Poi sul TV apri
**Impostazioni → Account Stremio** e premi **Sincronizza gli addon**.

![La schermata Impostazioni: le categorie a sinistra, il contenuto a destra](docs/img/impostazioni.jpg)

---

## Usarla col telecomando

**Per guardare qualcosa:** scegli un titolo, premi **OK**, poi **Guarda ora** (per le serie *Guarda* con il numero
dell'episodio). Salotto sceglie la sorgente da sola. Se vuoi decidere tu, premi **Scegli la sorgente**.

| Dove sei | Tasto | Cosa fa |
|---|---|---|
| Ovunque | Frecce, **OK** | Ti muovi, scegli |
| Ovunque | **Indietro** | Torni indietro. Nella Home, due volte per uscire |
| Home | **Giallo** | Apre "Stasera cosa guardo?" |
| Cerca | **Rosso** | Toglie una ricerca dalle ultime fatte |
| Episodi e stagioni di una serie | **Rosso** | Segni come visto o non visto: l'episodio, tutti fino a quello, o la stagione |
| Durante un film | **OK** | Pausa e riprendi |
| Durante un film | **◀ ▶** | Indietro o avanti di 10 secondi. Tieni premuto per andare più veloce |
| Durante un film | **CH +** / **CH −** | Avanti o indietro di 5 minuti |
| Durante un film | **▲** | Audio e sottotitoli, anche dimensione, colore e posizione |
| Durante un film | **Indietro** due volte | Esci. Il punto resta salvato |
| Durante un film | **Rosso** | Passa a una sorgente più leggera, quando Salotto te lo propone |
| Canali in diretta | **▲ ▼**, numeri | Cambi canale |
| Canali in diretta | **OK** | Elenco dei canali |
| Canali in diretta | **Rosso** | Aggiungi o togli dai preferiti |

**Il telecomando non ha i tasti colorati?** Premi **123**: numeri e colori compaiono sullo schermo (se non li vedi, premilo ancora).

---

## Funzioni facoltative

Salotto va bene anche senza. Si attivano tutte dall'**ingranaggio** in alto a destra.

### Guarda su Netflix, Prime Video e gli altri

Se un titolo è compreso in un tuo abbonamento, la sua scheda mostra "Guarda su…" e apre l'app del TV.
La stessa chiave fa funzionare anche "Stasera cosa guardo?".

1. Dal PC o dal telefono crea un account gratuito su [themoviedb.org](https://www.themoviedb.org).
2. Nelle impostazioni di quell'account apri **API**, richiedi una chiave e copiala.
3. Sul TV apri **Impostazioni → Abbonamenti**, scrivila in **Chiave TMDB** e premi **Salva**.
4. Nella stessa pagina seleziona i servizi che paghi.

✅ *In alto nella pagina c'è scritto "Pronto".* Di solito si apre l'app del servizio, non direttamente il film: lì devi cercarlo.

### Sorgenti torrent

Il TV non sa scaricare torrent: lo fa per lui un PC di casa, che deve restare **acceso con Stremio aperto**.

1. Sul PC installa Stremio da [stremio.com](https://www.stremio.com) e aprilo.
2. Se Windows chiede il permesso di rete, scegli **Consenti** per le **reti private**.
3. Sul TV apri **Impostazioni → Server di streaming** e premi **Cerca nella rete**.

✅ *Compare **PC acceso** col pallino verde.* Se non lo trova: [docs/server-streaming.md](docs/server-streaming.md).

### Refract

[Refract](https://getrefract.app) tiene il conto degli episodi visti. In **Impostazioni → Refract** compare un codice:
apri `getrefract.app/device` sul telefono, scrivilo e conferma. Salotto segna solo le serie, mai i film.
Anche gli episodi che segni a mano col tasto **Rosso** vengono aggiornati su Refract: se sono molti ci vuole qualche minuto.
Aprendo una serie, gli episodi che hai già visto su Refract prendono la spunta anche sul TV.

### Canali in diretta

Salotto non include canali: usa la tua playlist M3U (e, se l'hai, la guida XMLTV). Apri la sezione **TV** e premi
**+**, oppure **Impostazioni → TV in diretta**. Inquadra il QR col telefono, incolla l'indirizzo della playlist
e premi invio: il TV la carica da solo. Puoi anche scriverlo col telecomando. Dettagli in
[docs/tv-in-diretta.md](docs/tv-in-diretta.md).

---

## Aggiornare Salotto

1. **Scarica di nuovo** lo ZIP da questa pagina (Passo 7). Non riusare quello vecchio: rimetteresti la versione
   di prima, e perderesti le correzioni.
2. Cancella la cartella `C:\Salotto` ed estrai lì il nuovo ZIP.
3. Accendi il TV e fai doppio clic su `install.bat` (Passo 8). Ti chiederà di nuovo l'indirizzo del TV.

Gli altri passi non servono più, e impostazioni e progressi restano salvati. Se però il TV non risponde, ricontrolla
i due indirizzi (Passo 1): col tempo il router può cambiarli. Se è cambiato quello del PC, rifai anche il Passo 2. Lascia **Developer mode** su On,
altrimenti dovrai riattivarlo.

---

## Qualcosa non funziona

### Durante l'installazione

| Cosa vedi | Cosa fare |
|---|---|
| `Il TV non risponde` | Nell'ordine: 1) il TV è acceso? 2) PC e TV sono sullo stesso router? 3) nel Passo 2 hai scritto l'indirizzo **del PC**, ed è ancora quello? 4) hai riavviato il TV tenendo premuto il tasto? 5) hai scritto giusto l'indirizzo del TV? Se è sbagliato o è cambiato, vedi la riga sotto. |
| Usa un indirizzo del TV sbagliato, senza chiederlo | Cancella il file `.salotto.local.json` in `C:\Salotto\salotto-tv-main` e rifai il Passo 8. |
| `Tizen Studio non trovato` | Non è in `C:\tizen-studio`. Reinstallalo lì (Passo 3), oppure [indica la tua cartella](docs/installazione.md#opzioni-degli-script). |
| `Pacchetto non creato` | Il certificato manca o ha un altro nome. Dev'essere `Salotto`, con la S maiuscola (Passo 5). |
| `Installazione non riuscita` | Quasi sempre è il certificato: dev'essere **Samsung** e non *Tizen* (Passo 5). Poi rifai il Passo 6. Se avevi già Salotto, firmata con un altro certificato, toglila dal TV e riprova: perderai le impostazioni. |
| Nel certificato manca il codice del TV (DUID) | Il TV non è collegato. Rifai il Passo 4, poi il Passo 5. |
| Il certificato non viene rilasciato, o dà errore dopo l'accesso Samsung | Nel Package Manager aggiorna **Samsung Certificate Extension** alla 2.0.74 o più recente. |
| `install.bat` si apre e dice che non trova `salotto.ps1` | Lo stai aprendo dentro lo ZIP. Estrailo prima (Passo 7). |

### Quando la usi

| Cosa vedi | Cosa fare |
|---|---|
| I film ci sono ma nessuno parte: "Nessuna sorgente riproducibile" | Nessun addon fornisce quel video. Controlla gli addon del tuo account Stremio, poi premi **Sincronizza gli addon**. |
| Le sorgenti torrent sono in grigio, o compare "Il PC di casa è spento" | Accendi il PC e apri Stremio ([Sorgenti torrent](#sorgenti-torrent)). |
| Il video si ferma spesso | Premi **Rosso** quando te lo propone, oppure scegli una preferenza più leggera in **Impostazioni → Riproduzione → Cosa preferire**. |
| Il video non ha audio, o ha colori verdi e viola | È un formato che il TV non legge (DTS o Dolby Vision). Torna indietro e scegli un'altra sorgente. |
| L'app è lenta | In **Impostazioni → Aspetto e info** spegni **Animazioni complete**. |
| L'app è vuota | Controlla che il TV sia collegato a internet, poi chiudi e riapri Salotto. |
| Una correzione recente è sparita | Hai installato uno ZIP vecchio: segui [Aggiornare Salotto](#aggiornare-salotto). |

**Ancora bloccato?** [Apri una segnalazione](https://github.com/vraffaele/salotto-tv/issues/new/choose) scrivendo a che passo sei e
allegando una foto dell'errore. Se il problema è dentro l'app, premi il tasto **Blu** e fotografa il log tecnico.
Prima di inviare, copri email, password e link personali.

---

## Sviluppo

*Da qui in poi è materiale per programmatori: per usare Salotto non serve.*

L'app parla il protocollo pubblico degli addon Stremio e riproduce i video col player hardware del TV (AVPlay).
Di base sono attivi solo Cinemeta (schede) e OpenSubtitles (sottotitoli), entrambi ufficiali.

```text
src/                 l'app Tizen, così come finisce nel pacchetto .wgt
  config.xml         manifest Tizen (id, versione, permessi)
  index.html         tutte le schermate
  css/style.css      grafica 1920×1080
  lib/               librerie esterne (pako per la guida TV compressa, qrcode per i QR)
  js/core/           utilità, log, storage, rete, protocollo addon, account, progressi, TV in diretta
  js/ui/             navigazione col telecomando e componenti
  js/player/         player AVPlay, sottotitoli, fallback HTML5 per il PC
  js/screens/        una schermata per file (home, cerca, scheda, sorgenti, impostazioni…)
  js/main.js         avvio e tasti
scripts/             build, installazione e debug sul TV
tools/               controlli e server di sviluppo
docs/                guide
```

Com'è organizzato il codice e perché: **[docs/architettura.md](docs/architettura.md)**.

**Provare nel browser.** Fuori dal TV l'app usa un `<video>` HTML5 al posto di AVPlay,
quindi buona parte si può provare sul PC con le frecce della tastiera (Esc = Indietro):

```bash
npm run serve        # http://localhost:8080
```

Senza Node va bene anche `python -m http.server 8080 -d src`.

**Controlli.** Servono Node.js 20+:

```bash
npm install
npm test             # ESLint, controlli di coerenza e test
```

Il codice deve girare su **Chromium 56**: sintassi ES5, niente `Promise.prototype.finally`,
CSS grid o `backdrop-filter`. ESLint blocca le API più comuni che mancano. Le regole complete sono in
[CONTRIBUTING.md](CONTRIBUTING.md).

**Installazione da terminale e debug sul TV.** Comandi e opzioni degli script sono in
[docs/installazione.md](docs/installazione.md#opzioni-degli-script). In più, dentro l'app,
*Impostazioni → Aspetto e info → Log tecnico* mostra richieste agli addon ed errori del player.

## Versioni

Le novità di ogni versione sono nel [CHANGELOG](CHANGELOG.md). Per pubblicarne una nuova:
aggiorna la versione in `src/config.xml`, `src/js/core/util.js` e `package.json`, sposta le voci
di *Unreleased* nel CHANGELOG, poi crea il tag `vX.Y.Z`. `npm run check` verifica che le versioni coincidano.

## Avvertenze

Salotto è un progetto indipendente e non è affiliato a Stremio, Samsung o ai fornitori degli addon.
Usa solo protocolli e API pubbliche. Sei responsabile degli addon che configuri e dei contenuti
a cui accedi: usa solo fonti che hai il diritto di guardare.

## Licenza

Codice rilasciato con licenza [MIT](LICENSE). I font Outfit e Inter sono distribuiti con la
[SIL Open Font License 1.1](src/fonts/OFL.txt); pako e qrcode-generator con la licenza MIT ([pako](src/lib/pako-LICENSE.txt), [qrcode](src/lib/qrcode-LICENSE.txt)).
