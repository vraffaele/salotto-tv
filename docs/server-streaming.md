# Server di streaming (sorgenti torrent)

Molti addon restituiscono sorgenti di tipo torrent: invece di un link HTTP hanno un `infoHash`
(e spesso un `fileIdx`, il numero del file dentro il torrent). Il TV non sa scaricare torrent,
quindi Salotto si appoggia al **server di streaming di Stremio** acceso su un PC della stessa rete:
il PC scarica il torrent e lo offre al TV come un normale file video via HTTP.

> Salotto è un client generico: usa solo addon e contenuti che hai il diritto di guardare.
> Per le prove vanno benissimo i film liberi della Blender Foundation (Sintel, Big Buck Bunny,
> Tears of Steel) o i film di pubblico dominio dell'Internet Archive.

## Sul PC

1. Installa **Stremio** per Windows, macOS o Linux da stremio.com. Il server di streaming è incluso
   e parte da solo quando apri Stremio (porta **11470**).
2. Al primo avvio Windows chiede se consentire l'accesso alla rete a `stremio-runtime`:
   consenti almeno le **reti private**. Se hai risposto no, aggiungi la regola da
   *Windows Defender Firewall → Consenti app* oppure (PowerShell da amministratore):
   ```powershell
   New-NetFirewallRule -DisplayName "Stremio server" -Direction Inbound -Protocol TCP -LocalPort 11470 -Action Allow -Profile Private
   ```
3. La rete Wi-Fi/Ethernet del PC deve essere impostata come **privata**.
4. Annota l'IP del PC (`ipconfig`, voce IPv4). Conviene fissarlo nel router (DHCP statico),
   così non cambia.

Per tenere acceso solo il server, senza la finestra di Stremio, su Windows:
```powershell
& "$env:LOCALAPPDATA\Programs\Stremio\stremio-runtime.exe" "$env:LOCALAPPDATA\Programs\Stremio\server.js"
```

In alternativa c'è l'immagine Docker ufficiale `stremio/server` (porta 11470).

Prova dal telefono o da un altro PC: `http://<ip-del-pc>:11470/stats.json` deve rispondere con `{}` o con
l'elenco dei torrent attivi.

## Sul TV

*Impostazioni → Server di streaming*:

- scrivi l'IP del PC (la porta 11470 si aggiunge da sola) e premi **Salva**, oppure
- premi **Cerca nella rete**: Salotto prova tutti gli indirizzi della rete di casa (qualche secondo).

Il pallino diventa verde ("PC acceso") se il server risponde. Da quel momento le sorgenti torrent non sono più in grigio
e hanno l'etichetta *Torrent*. Scegliendone una, Salotto chiede al PC di avviare il torrent, mostra
quanti peer ha trovato e apre il player appena il video è pronto. Indietro annulla l'attesa.

**Riproduzione dei torrent**:

- *Diretta* (consigliata): il TV riceve il file originale. Funziona per MP4/MKV in H.264 o HEVC.
- *Compatibile (sperimentale)*: il PC converte il video in HLS (H.264/HEVC + AAC/AC3).
  Serve per i file che il TV non legge (per esempio audio DTS), ma usa molta CPU sul PC.

## Come funziona

| Cosa | Indirizzo sul server |
|---|---|
| Verifica | `GET /stats.json` |
| Preparazione | `POST /<infoHash>/create` con tracker (`peerSearch`) e, se manca `fileIdx`, stagione ed episodio (`guessFileIdx`): il server risponde con il file giusto (`guessedFileIdx`) |
| Video diretto | `GET /<infoHash>/<fileIdx>?tr=<tracker>…` (`-1` se il file resta sconosciuto: lo sceglie il server) |
| Stato del torrent | `GET /<infoHash>/stats.json` (peer, velocità) |
| Video convertito | `GET /hlsv2/<id>/master.m3u8?mediaURL=<video diretto>&videoCodecs=…&audioCodecs=…` |

Il codice è in `src/js/core/streaming.js` (`StreamServer`). L'IP del TV per la ricerca automatica
viene da `webapis.network.getIp()` (privilegio `network.public` in `config.xml`); nel browser del PC
si prova con WebRTC, che però spesso è nascosto: lì conviene scrivere l'indirizzo a mano.

## Quando il PC è spento

All'avvio, e ogni volta che si sceglie una sorgente torrent, l'app chiede `/stats.json` al server
con un timeout di 3 secondi (`StreamServer.probe`). Se non risponde:

- compare la schermata **"Il PC di casa è spento"** (`ui/pcalert.js`) con *Riprova* e *Sfoglia il catalogo*;
- nella barra della Home resta l'icona rossa **PC spento**, che riapre la schermata;
- le sorgenti torrent restano nell'elenco ma attenuate, con l'avviso; i link diretti e il catalogo funzionano.

Finché il PC è spento l'app riprova da sola ogni 20 secondi. Quando il server torna a rispondere
compare un avviso e, se si era scelta una sorgente, parte quella.
