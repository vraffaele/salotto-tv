# Salotto

Client per **addon Stremio** pensato per i **TV Samsung Tizen del 2018** (Tizen 4.0, motore web Chromium 56),
dove l'app ufficiale non è disponibile. Riproduce i video col player hardware del TV (**AVPlay**),
è leggero, si usa tutto col telecomando e non ha pubblicità né tracciamento.

> *English summary:* Salotto is a lightweight Stremio-addon client for 2018 Samsung Tizen TVs
> (Tizen 4.0 / Chromium 56). It speaks the public Stremio addon protocol, plays streams through the
> TV's hardware AVPlay decoder and is built for remote-control navigation. The UI and docs are in Italian.

Sviluppato e provato su un **Samsung QE65Q6FNA**. Dovrebbe funzionare sui Samsung Tizen dal 2018 in poi.

## Funzioni

- **Home** con "Continua a guardare" e i cataloghi di tutti gli addon, divisi in Film, Serie e TV
- **Stasera cosa guardo?**: dici quanto tempo hai e che genere vuoi, e propone tre titoli, prima quelli nei tuoi abbonamenti
- **Ricerca** su tutti gli addon che la supportano, con tastiera a schermo pensata per il telecomando
- **Scheda** di film e serie con stagioni, episodi, progressi e "Riprendi da…"
- **Scelta automatica della sorgente**: "Guarda ora" parte subito con la migliore per qualità, peso e lingua; a mano si può sempre cambiare
- **Sorgenti** da tutti gli addon in parallelo, con etichette di qualità e avvisi sui formati,
  filtri per fonte, qualità, HDR, codec, audio, lingua e tipo, e ordinamento (le scelte restano memorizzate)
  che il TV non decodifica (DTS, solo Dolby Vision)
- **Player AVPlay**: salti di 10 s e 5 min, menu audio e sottotitoli (SRT/VTT, ritardo regolabile),
  prossimo episodio automatico
- **Lingua preferita**: sceglie l'audio giusto o attiva i sottotitoli nella tua lingua
- **Account Stremio**: accesso col telefono (QR) o con email e password, poi importa gli stessi addon
  che usi altrove
- **TV in diretta**: canali da una playlist M3U con guida dei programmi (XMLTV), zapping con ▲▼ e
  numeri, elenco canali, preferiti. Dettagli in [docs/tv-in-diretta.md](docs/tv-in-diretta.md)

Salotto è un client generico: **non include né consiglia addon di contenuti**. Usa gli addon che hai
configurato nel tuo account Stremio; di default sono attivi solo Cinemeta (schede) e OpenSubtitles
(sottotitoli), entrambi ufficiali.

### Limiti noti

- Le sorgenti **torrent** si riproducono solo con un server di streaming di Stremio acceso su un PC di casa
  (vedi [docs/server-streaming.md](docs/server-streaming.md)); senza, restano in grigio.
- I Samsung 2018 non decodificano l'audio **DTS** e non supportano il **Dolby Vision** (hanno HDR10+).

## Installazione

Serve un PC Windows o Linux sulla stessa rete del TV, con **Tizen Studio**, e un account Samsung
per il certificato. La procedura completa, passo per passo, è in
**[docs/installazione.md](docs/installazione.md)**. In breve, una volta preparati TV e certificato:

```powershell
.\scripts\salotto.ps1 install -TvIp 192.168.1.50
```

Su Windows basta anche un doppio clic su `scripts\install.bat`. Su Linux/macOS:

```bash
scripts/salotto.sh install 192.168.1.50
```

## Sviluppo

```text
src/                 l'app Tizen, così come finisce nel pacchetto .wgt
  config.xml         manifest Tizen (id, versione, permessi)
  index.html         tutte le schermate
  css/style.css      grafica 1920×1080
  lib/               librerie esterne (pako, per la guida TV compressa)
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
npm test             # ESLint + controlli di coerenza + test della TV in diretta
```

Il codice deve girare su **Chromium 56**: sintassi ES5, niente `Promise.prototype.finally`,
CSS grid o `backdrop-filter`. ESLint blocca le API più comuni che mancano. Le regole complete sono in
[CONTRIBUTING.md](CONTRIBUTING.md).

**Debug sul TV.** `.\scripts\salotto.ps1 debug` avvia l'app in modalità debug. In più, dentro l'app,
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
[SIL Open Font License 1.1](src/fonts/OFL.txt); pako con la [licenza MIT](src/lib/pako-LICENSE.txt).
