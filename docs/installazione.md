# Installare Salotto sul TV Samsung

Guida per installare **Salotto** su un TV Samsung Tizen (provata su un QE65Q6FNA del 2018, Tizen 4.0).
Si fa **una volta sola** e servono circa 30 minuti. Dopo, l'app resta sul TV come tutte le altre.

---

## Cosa serve

- Il **PC** (Windows oppure Linux), sulla **stessa rete Wi-Fi** del TV
- Questo repository, scaricato o clonato (`git clone`, oppure *Code → Download ZIP* su GitHub)
- Un **account Samsung** (va bene quello del telefono o del TV)
- Il telecomando del TV

> Il PC serve solo per installare. Poi puoi anche spegnerlo per sempre.

---

## Passo 1 — Installa Tizen Studio sul PC

1. Vai su **developer.samsung.com → Smart TV → Develop → Tools → Tizen Studio** e scarica l'installer per il tuo sistema.
2. Installalo:
   - **Windows:** avvia il `.exe` e lascia la cartella predefinita, `C:\tizen-studio`.
   - **Linux:** da terminale
     ```bash
     chmod +x web-ide_Tizen_Studio_*.bin
     ./web-ide_Tizen_Studio_*.bin
     ```
     La cartella predefinita è `~/tizen-studio`.
     Tizen Studio è pensato per Ubuntu: su altre distribuzioni (per esempio Fedora) se mancano librerie o il Package Manager non si apre, usa direttamente il PC Windows.
3. Alla fine si apre il **Package Manager** (se non si apre, cercalo nel menu Start o in `tizen-studio/package-manager/`).
4. Nella scheda **Extension SDK** installa:
   - **TV Extensions** (l'ultima versione)
   - **Samsung Certificate Extension**

---

## Passo 2 — Trova gli indirizzi IP

**IP del PC**
- Windows: apri il Prompt dei comandi, scrivi `ipconfig` e leggi la riga *Indirizzo IPv4*, per esempio `192.168.1.20`.
- Linux: da terminale scrivi `ip -4 addr` e leggi l'indirizzo dopo `inet` della scheda Wi-Fi.

**IP del TV**
- Sul TV: **Impostazioni → Generali → Rete → Stato della rete → Impostazioni IP**, per esempio `192.168.1.50`.

Segnateli entrambi.

---

## Passo 3 — Attiva la modalità sviluppatore sul TV

1. Sul TV apri **App**, la schermata con tutte le app.
2. Digita col telecomando **1 2 3 4 5**.
   Lo Smart Control non ha i numeri: premi il tasto **123** per aprire il tastierino sullo schermo.
3. Nella finestra che compare:
   - **Developer mode → On**
   - **Host PC IP →** l'IP del **PC** (Passo 2)
   - **OK**
4. **Riavvia il TV**: tieni premuto il tasto di accensione finché non si spegne e riaccende.
5. Riapri **App**: in alto deve comparire la scritta **Developer Mode**.

---

## Passo 4 — Collega il PC al TV

1. Apri **Tizen Studio**.
2. Menu **Tools → Device Manager**.
3. Clicca **Remote Device Manager**, poi **+** e compila:
   - Name: `TV Salotto`
   - IP: l'IP del **TV**
   - Port: `26101`
4. Attiva l'interruttore **Connection** accanto al TV.
5. Il TV compare nella lista dei dispositivi del Device Manager. Lasciala aperta.

---

## Passo 5 — Crea il certificato Samsung

Serve a "firmare" l'app così che il TV accetti di installarla.

1. In Tizen Studio: **Tools → Certificate Manager**.
2. Clicca **+** per creare un nuovo profilo.
3. Scegli **Samsung** (non Tizen!) e poi il tipo di dispositivo **TV**.
4. Nome del profilo: **`Salotto`** (è il nome che usano gli script; se ne scegli un altro, passalo con `-CertProfile`).
5. **Author certificate → Create a new author certificate**: metti un nome a piacere e una password, e **segnati la password**.
6. Quando lo chiede, **accedi col tuo account Samsung** nella finestra che si apre.
7. **Distributor certificate**: lascia *Privilege: Public*.
   Nella lista **DUID** deve esserci già il codice del TV, perché è collegato dal Passo 4. Se manca, torna al Passo 4 e ricollegalo.
8. **Finish**.

Poi, nel **Device Manager**: tasto destro sul TV → **Permit to install applications**.
Questo passaggio copia il certificato sul TV: senza, l'installazione viene rifiutata.

---

## Passo 6 — Crea il pacchetto e installalo

### Su Windows

Doppio clic su **`scripts\install.bat`**, oppure da PowerShell nella cartella del repository:

```powershell
.\scripts\salotto.ps1 install -TvIp 192.168.1.50
```

Lo script si collega al TV, crea il pacchetto firmato col profilo `Salotto`, lo salva in `dist\`
e lo installa. IP del TV e profilo vengono ricordati in `.salotto.local.json`, quindi la volta dopo
basta `.\scripts\salotto.ps1 install`. Se Tizen Studio non è in `C:\tizen-studio`, aggiungi
`-TizenStudio <cartella>`.

Se qualcosa non torna, `.\scripts\salotto.ps1 doctor` mostra profili certificato e TV collegati.

### Su Linux

```bash
scripts/salotto.sh install 192.168.1.50
```

### A mano, senza script

```bat
cd C:\tizen-studio\tools
sdb connect 192.168.1.50:26101
sdb devices
```

`sdb devices` mostra una riga con tre colonne: **la terza è il nome del TV**, per esempio `QE65Q6FNA`.

```bat
cd C:\tizen-studio\tools\ide\bin
tizen package -t wgt -s Salotto -- C:\percorso\del\repository\src
tizen install -n Salotto.wgt -t NOME_DEL_TV -- C:\percorso\del\repository\src
```

Se finisce con **"Installed the package"**, è fatta.

---

## Passo 7 — Primo avvio

1. Sul TV apri **App**: trovi **Salotto** in fondo all'elenco.
   Puoi spostarlo nella barra in basso: tieni premuto OK sull'icona → **Sposta**.
2. Vai in **Impostazioni → Account Stremio**, inquadra il QR col telefono, oppure scegli **Usa email e password** e premi **Accedi**.
3. Da quel momento gli addon si gestiscono da **web.stremio.com** (telefono o PC). Sul TV basta premere **Sincronizza gli addon**.
4. Facoltativo: puoi rimettere **Developer mode → Off** (App → 1 2 3 4 5). Salotto resta installato.

---

## Come si usa col telecomando

| Dove | Tasto | Cosa fa |
|---|---|---|
| Ovunque | Frecce / OK | Muoversi e scegliere |
| Ovunque | Indietro | Torna indietro (in home: due volte per uscire) |
| Player | OK o ⏯ | Pausa / riprendi |
| Player | ◀ ▶ | Salta indietro / avanti di 10 s (tenendo premuto accelera) |
| Player | CH + / CH − | Salta avanti / indietro di 5 minuti |
| Player | ▲ | Menu audio e sottotitoli (con ritardo regolabile) |
| Player | Indietro | Primo tocco: mostra i controlli. Secondo: esce e salva il punto |
| Prossimo episodio | OK / Indietro | Guarda subito / annulla |

---

## Aggiornare Salotto in futuro

Quando esce una versione nuova:

1. Riattiva **Developer mode** sul TV (Passo 3), se l'avevi spento.
2. Collega il TV (Passo 4).
3. Aggiorna il repository (`git pull`) e rifai solo il **Passo 6**.

Progressi e impostazioni restano salvati.

---

## Se qualcosa va storto

| Problema | Cosa fare |
|---|---|
| `sdb connect` non si collega | Controlla che PC e TV siano sulla stessa rete e che l'IP del PC nel Developer mode sia giusto. Riavvia il TV tenendo premuto il tasto di accensione. |
| Nel Certificate Manager non c'è il DUID del TV | Il TV non è collegato: rifai il Passo 4, poi ricrea il profilo. |
| Pacchetto non creato | Il profilo certificato non esiste o ha un altro nome: `.\scripts\salotto.ps1 doctor` li elenca. |
| Installazione rifiutata (errore di firma o certificato) | Il profilo dev'essere **Samsung**, non Tizen. Rifai **Permit to install applications** dal Device Manager. |
| `tizen` non è un comando riconosciuto | Usa gli script in `scripts/`, oppure il percorso completo `C:\tizen-studio\tools\ide\bin\tizen.bat` (Linux: `~/tizen-studio/tools/ide/bin/tizen`). |
| L'app si apre ma resta vuota | Controlla la connessione del TV, poi **Impostazioni → Aspetto e info → Log tecnico**. |
| Il video parte senza audio | Probabilmente è audio DTS, che questo TV non legge. Scegli una sorgente con AC3, DD+ o AAC, o usa il filtro *Audio → Senza DTS*. |
| Colori strani (verdi o viola) | È una sorgente solo Dolby Vision. Scegline una HDR o SDR, o usa il filtro *Colore → Senza solo Dolby Vision*. |
| Animazioni lente | **Impostazioni → Aspetto e info**, spegni **Animazioni complete** |
| Sorgenti torrent in grigio o "il torrent non parte" | Serve il server di streaming sul PC: vedi [server-streaming.md](server-streaming.md). |

Per qualunque altro errore apri **Impostazioni → Aspetto e info → Log tecnico** e allega una foto dello schermo quando apri una segnalazione.
