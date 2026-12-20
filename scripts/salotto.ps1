<#
.SYNOPSIS
    Pacchetto, installazione e debug di Salotto su un TV Samsung (Tizen).

.DESCRIPTION
    Comandi:
      build    crea il pacchetto firmato in dist\Salotto-<versione>.wgt
      install  build + collegamento al TV + installazione (predefinito)
      debug    avvia l'app sul TV in modalita debug
      doctor   controlla Tizen Studio, profili certificato e TV collegati

    IP del TV, profilo certificato e cartella di Tizen Studio vengono ricordati
    in .salotto.local.json (escluso da git).

.EXAMPLE
    .\scripts\salotto.ps1 install -TvIp 192.168.1.50

.EXAMPLE
    .\scripts\salotto.ps1 build -CertProfile Salotto
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('build', 'install', 'debug', 'doctor')]
    [string]$Command = 'install',
    [string]$TvIp,
    [string]$CertProfile,
    [string]$TizenStudio
)

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$Src = Join-Path $Root 'src'
$Stage = Join-Path $Root 'build\stage'
$Dist = Join-Path $Root 'dist'
$LocalConfig = Join-Path $Root '.salotto.local.json'
$SdbPort = 26101

function Write-Step([string]$Text) { Write-Host ''; Write-Host "==> $Text" -ForegroundColor Cyan }
function Stop-WithError([string]$Text) { Write-Host ''; Write-Host "[X] $Text" -ForegroundColor Red; exit 1 }

# --- configurazione: parametro > .salotto.local.json > variabile d'ambiente > predefinito ---
$saved = $null
if (Test-Path $LocalConfig) { $saved = Get-Content $LocalConfig -Raw | ConvertFrom-Json }
function Get-Setting($Value, [string]$Key, [string]$EnvName, $Default) {
    if ($Value) { return $Value }
    if ($saved -and $saved.$Key) { return $saved.$Key }
    $fromEnv = [Environment]::GetEnvironmentVariable($EnvName)
    if ($fromEnv) { return $fromEnv }
    return $Default
}
$TvIp = Get-Setting $TvIp 'tvIp' 'SALOTTO_TV_IP' $null
$CertProfile = Get-Setting $CertProfile 'certProfile' 'SALOTTO_CERT_PROFILE' 'Salotto'
$TizenStudio = Get-Setting $TizenStudio 'tizenStudio' 'TIZEN_STUDIO' 'C:\tizen-studio'

$Tizen = Join-Path $TizenStudio 'tools\ide\bin\tizen.bat'
$Sdb = Join-Path $TizenStudio 'tools\sdb.exe'

function Save-Settings {
    [ordered]@{ tvIp = $TvIp; certProfile = $CertProfile; tizenStudio = $TizenStudio } |
        ConvertTo-Json | Set-Content -Path $LocalConfig -Encoding UTF8
}

function Assert-TizenStudio {
    if (-not (Test-Path $Tizen)) { Stop-WithError "Tizen Studio non trovato in $TizenStudio (usa -TizenStudio <cartella>)." }
    if (-not (Test-Path $Sdb)) { Stop-WithError "sdb non trovato in $Sdb." }
}

function Get-AppInfo {
    [xml]$config = Get-Content (Join-Path $Src 'config.xml') -Raw -Encoding UTF8
    [pscustomobject]@{
        Version = $config.widget.version
        AppId   = $config.widget.application.id
        Name    = $config.widget.name
    }
}

function Connect-Tv {
    if (-not $TvIp) { $script:TvIp = Read-Host 'IP del TV (es. 192.168.1.50)' }
    if (-not $TvIp) { Stop-WithError 'Serve l''IP del TV.' }
    Save-Settings
    Write-Step "Collegamento al TV $($TvIp):$SdbPort"
    & $Sdb connect "$($TvIp):$SdbPort" | Out-Host
    $pattern = '^' + [regex]::Escape("$($TvIp):$SdbPort") + '\s+\S+\s+(\S+)'
    $line = & $Sdb devices | Select-String -Pattern $pattern | Select-Object -First 1
    if (-not $line) {
        Stop-WithError ("Il TV non risponde. Controlla che TV e PC siano sulla stessa rete, che sul TV " +
            "sia attivo Developer mode con l'IP di questo PC e che il TV sia stato riavviato dopo.")
    }
    $name = $line.Matches[0].Groups[1].Value
    Write-Host "    collegato: $name"
    return $name
}

function Invoke-Build {
    Assert-TizenStudio
    $app = Get-AppInfo
    Write-Step "Preparo $($app.Name) $($app.Version)"
    if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
    New-Item -ItemType Directory -Force -Path $Stage | Out-Null
    Copy-Item -Recurse -Path (Join-Path $Src '*') -Destination $Stage

    Write-Step "Pacchetto firmato col profilo certificato '$CertProfile'"
    & $Tizen package -t wgt -s $CertProfile '--' $Stage | Out-Host
    $wgt = Get-ChildItem -Path $Stage -Filter '*.wgt' | Select-Object -First 1
    if (-not $wgt) {
        Stop-WithError ("Pacchetto non creato. Esiste il profilo certificato '$CertProfile' " +
            "(Certificate Manager, tipo Samsung > TV)? Prova: .\scripts\salotto.ps1 doctor")
    }
    New-Item -ItemType Directory -Force -Path $Dist | Out-Null
    $out = Join-Path $Dist ("{0}-{1}.wgt" -f $app.Name, $app.Version)
    Copy-Item -Force $wgt.FullName $out
    Write-Host "    pacchetto: $out"
    return $wgt
}

function Invoke-Install {
    Assert-TizenStudio
    $device = Connect-Tv
    $wgt = Invoke-Build
    Write-Step "Installo sul TV $device"
    $log = & $Tizen install -n $wgt.Name -t $device '--' $Stage
    $log | Out-Host
    if (-not ($log -match 'Installed the package')) { Stop-WithError 'Installazione non riuscita: leggi il log qui sopra.' }
    Write-Host ''
    Write-Host 'Fatto! Trovi Salotto tra le App del TV.' -ForegroundColor Green
}

function Invoke-Debug {
    Assert-TizenStudio
    $app = Get-AppInfo
    Connect-Tv | Out-Null
    Write-Step "Avvio $($app.AppId) in modalita debug"
    & $Sdb -s "$($TvIp):$SdbPort" shell 0 debug $app.AppId 300 | Out-Host
}

function Invoke-Doctor {
    $app = Get-AppInfo
    Write-Step 'Progetto'
    Write-Host "    app: $($app.Name) $($app.Version) ($($app.AppId))"
    Write-Host "    profilo certificato: $CertProfile"
    Write-Host "    IP del TV salvato: $(if ($TvIp) { $TvIp } else { '-' })"
    Assert-TizenStudio
    Write-Host "    Tizen Studio: $TizenStudio"
    Write-Step 'Profili certificato'
    & $Tizen security-profiles list | Out-Host
    Write-Step 'Dispositivi collegati'
    & $Sdb devices | Out-Host
}

switch ($Command) {
    'build' { Invoke-Build | Out-Null }
    'install' { Invoke-Install }
    'debug' { Invoke-Debug }
    'doctor' { Invoke-Doctor }
}
