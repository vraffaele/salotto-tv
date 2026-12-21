# Installazione: Linux, macOS e opzioni avanzate

> **Prima installazione da Windows?** Segui la [guida passo per passo del README](../README.md#installazione-passo-per-passo).
> Qui ci sono solo le differenze per gli altri sistemi, le opzioni degli script e la procedura a mano.

## Linux e macOS

La procedura è quella del README, con queste differenze:

- **Passo 1.** L'IP del PC si legge con `ip -4 addr` su Linux (dopo `inet`, nella scheda Wi-Fi), oppure in
  *Impostazioni di Sistema → Rete* su macOS.
- **Passo 3.** Su Linux l'installer si avvia da terminale:
  ```bash
  chmod +x web-ide_Tizen_Studio_*.bin
  ./web-ide_Tizen_Studio_*.bin
  ```
  La cartella predefinita è `~/tizen-studio`. Tizen Studio è pensato per Ubuntu: se su altre distribuzioni
  (per esempio Fedora) mancano librerie o il Package Manager non si apre, conviene usare un PC Windows.
- **Passo 8.** Dalla cartella del repository:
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
[Qualcosa non funziona](../README.md#qualcosa-non-funziona).
