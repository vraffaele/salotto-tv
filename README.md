# Salotto

Salotto è un'app per i TV Samsung che mette film, serie e canali in diretta in un posto solo e si usa interamente
col telecomando. Prende i contenuti dagli addon del tuo account [Stremio](https://www.stremio.com). È nata per i
modelli del 2018, dove l'app ufficiale di Stremio non c'è.

![Stasera cosa guardo?: scegli quanto tempo hai](docs/img/stasera.jpg)

Non contiene film, serie o canali e non ne consiglia: usa solo le fonti che aggiungi tu. Non ha pubblicità e non
raccoglie dati.

*Salotto is a Stremio addon client for 2018 and later Samsung TVs (Tizen, Chromium 56). The app and its docs are in Italian.*

## Cosa ci puoi fare

- **Guardare film e serie.** Premi *Guarda ora* e Salotto sceglie la sorgente più adatta. Se non parte, passa alla
  successiva. Puoi anche sceglierla tu, con filtri per qualità, lingua, codec e audio.
- **Riprendere da dove eri rimasto**, anche se avevi iniziato con Stremio sul telefono o sul PC, e passare da solo
  all'episodio dopo.
- **Saltare la sigla** degli episodi con OK, quando se ne conoscono i tempi.
- **Segnare come visti** film, episodi o stagioni intere.
- **Regolare i sottotitoli**: lingua, ritardo, dimensione, colore, sfondo e posizione.
- **Farti consigliare qualcosa.** *Stasera cosa guardo?* ti chiede quanto tempo hai e che genere vuoi, poi propone tre titoli.
- **Passare da un titolo all'altro.** In fondo alla scheda trovi gli altri film della saga e i titoli simili.
- **Aprire Netflix, Prime Video e altre app** quando il titolo è compreso in un tuo abbonamento.
- **Guardare canali in diretta** da una tua playlist, con la guida dei programmi a griglia.

Appena installata, Salotto mostra il catalogo con trame e locandine. Per far partire i video serve almeno un addon
che li fornisca. Il resto si attiva quando vuoi: vedi [Funzioni da attivare](#funzioni-da-attivare).

## Su quali TV funziona

La uso su un **Samsung QE65Q6FNA del 2018**. Dovrebbe andare sui Samsung dal 2018 in poi, ma su altri modelli non è
stata provata. Sui TV di altre marche non funziona.

I Samsung del 2018 non riproducono l'audio DTS né i video solo Dolby Vision: Salotto di base nasconde quelle sorgenti.

## Installazione

Salotto non è nello store del TV: si installa da un PC collegato alla stessa rete. Servono Tizen Studio, il programma
gratuito di Samsung, e un account Samsung. La prima volta ci vuole un po' di pazienza, gli aggiornamenti invece sono
un doppio clic.

**[Guida all'installazione, passo per passo](docs/installazione.md)**

### Primo avvio

1. Sul TV apri **App** e cerca **Salotto**, di solito in fondo all'elenco.
2. Vai sull'ingranaggio in alto a destra, poi **Account Stremio**.
3. Inquadra il codice QR col telefono e conferma l'accesso. I tuoi addon e la tua libreria arrivano sul TV.

Gli addon si aggiungono e si tolgono da [web.stremio.com](https://web.stremio.com). Dopo ogni modifica, sul TV premi
**Impostazioni → Account Stremio → Sincronizza gli addon**. Salotto legge la libreria ma non la modifica: quello che
guardi sul TV non arriva su Stremio.

### Aggiornare

Scarica di nuovo lo ZIP del progetto, estrailo al posto di quello vecchio e lancia `scripts\install.bat`
col TV acceso. Impostazioni e progressi restano. I dettagli sono [nella guida](docs/installazione.md#aggiornare).

## Telecomando

Ci si muove con le frecce, si sceglie con **OK** e si torna con **Indietro**. Questi sono gli altri tasti utili.

**Nei menu**

| Dove | Tasto | Cosa fa |
|---|---|---|
| Home | Giallo | Apre *Stasera cosa guardo?* |
| Home | Verde | Apre il divano: chi sta guardando? (nella sezione TV apre la guida) |
| Episodi e stagioni | Rosso | Segna come visto o non visto |
| Elenco delle sorgenti | Rosso | Annulla il caricamento di un torrent, oppure azzera i filtri |
| Ultime ricerche | Rosso | Toglie la ricerca |

**Durante un film o un episodio**

| Tasto | Cosa fa |
|---|---|
| OK | Pausa e riprendi; durante la sigla, quando compare il pulsante, *Salta sigla* |
| ◀ ▶ | 10 secondi indietro o avanti; tenendo premuto va più veloce |
| CH + / CH − | 5 minuti avanti o indietro |
| ▲ | Audio e sottotitoli |
| Rosso | Passa a una sorgente più leggera, quando Salotto lo propone |

**Durante la diretta**

| Tasto | Cosa fa |
|---|---|
| ▲ ▼ oppure CH + / CH − | Cambia canale |
| Numeri | Va a quel canale |
| OK | Elenco dei canali |
| Rosso | Aggiunge o toglie dai preferiti |

Se il telecomando non ha i tasti colorati, premi **123**: compaiono sullo schermo.

## Funzioni da attivare

Si trovano tutte nelle Impostazioni, dall'ingranaggio in alto a destra. Nessuna è obbligatoria.

![Le impostazioni di Salotto](docs/img/impostazioni.jpg)

### Netflix, Prime Video, "Stasera cosa guardo?" e titoli simili

Serve una chiave gratuita di TMDB, il sito da cui arrivano le informazioni sui titoli.

1. Crea un account su [themoviedb.org](https://www.themoviedb.org) e richiedi una chiave nella sezione **API** delle impostazioni.
2. Sul TV apri **Impostazioni → Abbonamenti**, scrivila in **Chiave TMDB** e premi **Salva**.
3. Seleziona i servizi che paghi.

Nella scheda di un titolo compreso comparirà *Guarda su…*. Di solito si apre l'app del servizio, non direttamente il
film: lì va cercato.

Con la stessa chiave, in fondo alla scheda compaiono la saga e i titoli simili.

### Torrent

Il TV non scarica torrent: lo fa un PC di casa, che deve restare acceso con Stremio aperto.

1. Installa [Stremio](https://www.stremio.com) sul PC e aprilo. Se Windows chiede il permesso di rete, consenti le reti private.
2. Sul TV apri **Impostazioni → Server di streaming** e premi **Cerca nella rete**.

Se il PC non viene trovato, vedi [docs/server-streaming.md](docs/server-streaming.md).

### Refract

[Refract](https://getrefract.app) tiene il conto degli episodi visti. Apri **Impostazioni → Refract**, poi scrivi il
codice che compare su `getrefract.app/device` dal telefono.

Gli episodi che guardi o segni sul TV arrivano su Refract, e quelli già visti lì prendono la spunta sul TV quando apri
la serie. I film non vengono mai inviati.

### Salta sigla

È già attivo. I tempi delle sigle vengono da [TheIntroDB](https://theintrodb.org) e, se lì mancano, da
[IntroDB](https://introdb.app) (dati con licenza ODbL). Quando parte un episodio questi siti ricevono quale episodio è,
quanto dura il video e il tuo indirizzo IP. Se non vuoi, spegni **Pulsante "Salta sigla"** in **Impostazioni → Riproduzione**: Salotto non chiede più niente.

### Canali in diretta

Serve una tua playlist M3U e, se ce l'hai, una guida XMLTV. Apri la sezione **TV**, premi **+** e inquadra il QR: dal
telefono incolli l'indirizzo e il TV carica i canali. Altri dettagli in [docs/tv-in-diretta.md](docs/tv-in-diretta.md).

## Se qualcosa non va

| Problema | Cosa fare |
|---|---|
| Nessun film parte: "Nessuna sorgente riproducibile" | Nessun addon ha quel video. Controlla i tuoi addon e premi **Sincronizza gli addon** |
| "Il PC di casa è spento", torrent in grigio | Accendi il PC e apri Stremio |
| Il video si ferma spesso | Premi **Rosso** quando compare l'avviso, oppure scegli *Partenza veloce* in **Impostazioni → Riproduzione → Cosa preferire** |
| Manca l'audio, o i colori sono verdi e viola | Il TV non legge quel formato: scegli un'altra sorgente |
| Una spunta non arriva su Refract | Il motivo è scritto in **Impostazioni → Refract** |
| L'app è lenta | Spegni **Animazioni complete** in **Impostazioni → Aspetto e info** |
| Il catalogo è vuoto | Controlla la connessione del TV, poi chiudi e riapri Salotto |

Per i problemi di installazione c'è [una tabella nella guida](docs/installazione.md#se-qualcosa-va-storto).

Se non basta, [apri una segnalazione](https://github.com/vraffaele/salotto-tv/issues/new/choose). Il tasto **Blu** mostra
il log tecnico: una foto aiuta molto, ma copri email, password e link personali.

## Per chi sviluppa

L'app è JavaScript senza framework né build, perché deve girare su Chromium 56. Il codice è in `src/`, gli script per
il TV in `scripts/`, i test in `tools/`. Serve Node.js 20 o più recente.

```bash
npm install
npm run serve    # prova nel browser: http://localhost:8080, frecce per muoversi, Esc per tornare
npm test         # lint, controlli e test
```

Nel browser i video passano da un normale `<video>`; sul TV si usa AVPlay, il player di Samsung.

- [Architettura](docs/architettura.md): com'è diviso il codice e perché
- [CONTRIBUTING](CONTRIBUTING.md): regole del codice e pull request
- [CHANGELOG](CHANGELOG.md): novità di ogni versione

## Licenza e avvertenze

Il codice ha licenza [MIT](LICENSE). I font Outfit e Inter usano la [SIL Open Font License](src/fonts/OFL.txt);
[pako](src/lib/pako-LICENSE.txt) e [qrcode-generator](src/lib/qrcode-LICENSE.txt) la licenza MIT.

Salotto è un progetto indipendente, non affiliato a Stremio, Samsung o agli autori degli addon. Sei responsabile degli
addon che installi: usa solo fonti che hai il diritto di guardare.
