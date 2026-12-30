# Installazione

Questa guida è per **Windows**. Per gli altri sistemi leggi anche [Linux e macOS](#linux-e-macos).

I passi da 1 a 6 si fanno una volta sola. Per le versioni nuove basta [aggiornare](#aggiornare).

Ti servono:

- un PC con almeno 6 GB liberi e il TV acceso, collegati allo stesso router (non alla rete "ospiti")
- un [account Samsung](https://account.samsung.com)
- un posto dove segnare due indirizzi e una password

## 1. Trova gli indirizzi di PC e TV

Sono numeri come `192.168.1.20`. Quelli in questa guida sono esempi: usa i tuoi.

**PC:** premi il tasto Windows, scrivi `cmd` e premi Invio. Nella finestra scrivi `ipconfig` e cerca **Indirizzo IPv4**.
Se ce n'è più di uno, prendi quello della rete che ha un valore anche in *Gateway predefinito*.

**TV:** apri **Impostazioni → Generali → Rete → Stato della rete → Impostazioni IP** e leggi **Indirizzo IP**.

## 2. Attiva la modalità sviluppatore sul TV

1. Premi **Home** e apri **App**.
2. Digita **1 2 3 4 5**. Se il telecomando non ha i numeri, premi prima **123**.
3. Metti **Developer mode** su **On**.
4. In **Host PC IP** scrivi l'indirizzo **del PC** e premi **OK**.
5. Riavvia il TV tenendo premuto il tasto di accensione finché si spegne e si riaccende. Spegnerlo e basta non è sufficiente.

Se ha funzionato, riaprendo **App** in alto si legge *Developer Mode* o *Develop mode*.

## 3. Installa Tizen Studio

1. Dalla [pagina di Tizen Studio](https://developer.samsung.com/smarttv/develop/tools/tizen-studio.html) scarica la
   versione per Windows *with IDE installer*.
2. Installalo lasciando la cartella proposta, `C:\tizen-studio`. Se chiede Java, prendilo da [adoptium.net](https://adoptium.net).
3. Alla fine si apre il **Package Manager** (altrimenti cercalo nel menu Start). Nella scheda **Extension SDK** installa:
   - **TV Extensions**, la versione più alta
   - **Samsung Certificate Extension**, dalla 2.0.74 in su

Tizen Studio può avvisare che sarà sostituito da un'estensione di Visual Studio Code: ignoralo, per Salotto va bene questo.

## 4. Collega il PC al TV

1. Apri **Tizen Studio** e vai in **Tools → Device Manager**.
2. Clicca **Remote Device Manager**, poi **+**. Come nome scrivi `TV`, come indirizzo quello **del TV**, come porta `26101`.
3. Accendi l'interruttore **Connection**.

Nell'elenco deve comparire il modello del TV, per esempio `QE65Q6FNA`. Lascia aperta la finestra.

## 5. Crea il certificato

Senza un certificato Samsung il TV rifiuta l'app.

1. In Tizen Studio apri **Tools → Certificate Manager**. Se compare *Migration*, premi **Cancel**.
2. Premi **+**, scegli **Samsung** (non *Tizen*), poi **TV**.
3. Chiama il profilo `Salotto`, con la S maiuscola.
4. Scegli **Create a new author certificate**, metti un nome e una password e segnati la password.
5. Accedi col tuo account Samsung.
6. Scegli **Create a new distributor certificate** e lascia *Privilege* su **Public**. In **DUID** deve esserci il codice
   del TV: se manca, premi il **+** accanto al TV collegato.
7. Premi **Finish**.

Fai una copia della cartella `SamsungCertificate`, che trovi nella tua cartella utente: per aggiornare Salotto serve lo
stesso certificato. È personale, non condividerla.

## 6. Autorizza il TV

Nel **Device Manager** clicca col tasto destro sul TV e scegli **Permit to install applications**. Senza questo passo i
modelli del 2018 rifiutano l'installazione.

## 7. Installa Salotto

1. Nella [pagina del progetto](https://github.com/vraffaele/salotto-tv) premi **Code → Download ZIP**.
2. Estrai lo ZIP in `C:\Salotto`. Non lanciare i file dall'interno dello ZIP.
3. Col TV acceso, apri `C:\Salotto\salotto-tv-main\scripts` e fai doppio clic su `install.bat`.
   Se Windows lo blocca, premi **Ulteriori informazioni → Esegui comunque**.
4. Quando lo chiede, scrivi l'indirizzo del TV.

Alla fine compare **"Fatto! Trovi Salotto tra le App del TV."** Ora il PC serve solo per gli aggiornamenti e, se li usi,
per i torrent. Il seguito è in [Primo avvio](../README.md#primo-avvio).

## Aggiornare

1. Scarica di nuovo lo ZIP: quello vecchio contiene la versione vecchia.
2. Cancella `C:\Salotto` ed estrai lì quello nuovo.
3. Accendi il TV e lancia `install.bat`.

Impostazioni e progressi restano. Lascia **Developer mode** attivo sul TV. Se il TV non risponde, gli indirizzi
potrebbero essere cambiati: ricontrolla il passo 1 e, se è cambiato quello del PC, rifai il passo 2.

## Se qualcosa va storto

| Messaggio | Cosa fare |
|---|---|
| `Il TV non risponde` | Controlla che il TV sia acceso e sulla stessa rete, che al passo 2 ci sia l'indirizzo **del PC** e che il TV sia stato riavviato tenendo premuto il tasto |
| Usa un indirizzo del TV sbagliato senza chiederlo | Cancella `.salotto.local.json` dalla cartella `salotto-tv-main` e riprova |
| `Tizen Studio non trovato` | Non è in `C:\tizen-studio`: reinstallalo lì o [indica la cartella](#opzioni-degli-script) |
| `Pacchetto non creato` | Il profilo del certificato manca o non si chiama `Salotto` (passo 5) |
| `Installazione non riuscita` | Di solito il certificato è *Tizen* invece di *Samsung* (passo 5), oppure manca il passo 6. Se avevi installato Salotto con un altro certificato, toglila dal TV e riprova: perderai le impostazioni |
| Il campo DUID è vuoto | Il TV non è collegato: rifai il passo 4 |
| Il certificato non viene rilasciato | Aggiorna **Samsung Certificate Extension** alla 2.0.74 o più recente |
| Non trova `salotto.ps1` | Stai usando lo ZIP senza averlo estratto |

## Linux e macOS

I passi sono gli stessi, con queste differenze:

- **Passo 1.** L'IP del PC si legge con `ip -4 addr` su Linux (dopo `inet`, nella scheda Wi-Fi), oppure in
  *Impostazioni di Sistema → Rete* su macOS.
- **Passo 3.** Su Linux l'installer si avvia da terminale:
  ```bash
  chmod +x web-ide_Tizen_Studio_*.bin
  ./web-ide_Tizen_Studio_*.bin
  ```
  La cartella predefinita è `~/tizen-studio`. Tizen Studio è pensato per Ubuntu: se su altre distribuzioni
  (per esempio Fedora) mancano librerie o il Package Manager non si apre, conviene usare un PC Windows.
- **Passo 7.** Dalla cartella del repository:
  ```bash
  scripts/salotto.sh install 192.168.1.50   # metti l'IP del tuo TV
  ```

## Opzioni degli script

### Windows

`scripts\install.bat` accetta le stesse opzioni di `salotto.ps1 install`. Da PowerShell, nella cartella del repository:

```powershell
.\scripts\install.bat -TvIp 192.168.1.50
.\scripts\install.bat -TizenStudio "D:\tizen-studio"
.\scripts\install.bat -CertProfile AltroNome
```

IP del TV, profilo e cartella di Tizen Studio vengono ricordati in `.salotto.local.json`, escluso da git.
Il pacchetto firmato resta in `dist\`; `scripts\build.bat` lo crea senza installarlo.

Gli altri comandi passano da `salotto.ps1`. Con `-ExecutionPolicy Bypass` funzionano anche dove Windows blocca gli script:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\salotto.ps1 doctor   # profili certificato e TV collegati
powershell -ExecutionPolicy Bypass -File scripts\salotto.ps1 debug    # avvia l'app sul TV in modalità debug
```

### Linux e macOS

`scripts/salotto.sh build` crea solo il pacchetto. Le variabili sono `SALOTTO_CERT_PROFILE` (predefinito `Salotto`),
`TIZEN_STUDIO` (predefinito `~/tizen-studio`) e `SALOTTO_TV_IP`.

## A mano, senza script

Collegati al TV:

```bat
cd C:\tizen-studio\tools
sdb connect 192.168.1.50:26101
sdb devices
```

`sdb devices` mostra una riga con tre colonne: **la terza è il nome del TV**, per esempio `QE65Q6FNA`.
Poi crea il pacchetto e installalo. La cartella da indicare è **`src`**, non quella principale del repository:

```bat
cd C:\tizen-studio\tools\ide\bin
tizen package -t wgt -s Salotto -- C:\percorso\del\repository\src
tizen install -n Salotto.wgt -t NOME_DEL_TV -- C:\percorso\del\repository\src
```

Se finisce con **"Installed the package"**, è fatta. Per gli errori vedi
[Se qualcosa va storto](#se-qualcosa-va-storto).
