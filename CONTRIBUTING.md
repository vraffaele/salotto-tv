# Contribuire

## Preparazione

- Node.js 20 o più recente, poi `npm install`.
- Per provare sul TV: Tizen Studio e un profilo certificato Samsung (vedi la [guida all'installazione](docs/installazione.md)).

## Regole del codice

- **Compatibilità con Chromium 56.** Sintassi ES5 (`var`, `function`), niente moduli ES né transpiler.
  Prima di usare un'API del browser controlla che esista su Chrome 56; ESLint blocca le più comuni
  che mancano (`finally`, `padStart`, `flat`, `replaceAll`…). Nel CSS niente grid né `backdrop-filter`.
- **Un file, una responsabilità.** Una schermata nuova va in `src/js/screens/`, va aggiunta a
  `src/index.html` nel punto giusto dell'ordine di caricamento e descritta in `docs/architettura.md`.
- **Globali.** Ogni file dichiara i propri globali una volta sola e ha `'use strict';` in cima.
- **Stile.** Due spazi, apici singoli, punto e virgola, righe LF (vedi `.editorconfig`).
  Commenti e testi dell'interfaccia in italiano.
- **Niente segreti.** Mai certificati (`*.p12`), pacchetti firmati (`*.wgt`), password o `authKey`
  nel repository. `.gitignore` e `npm run check` aiutano, ma controlla sempre `git status`.

## Prima di aprire una pull request

1. `npm test` deve passare.
2. Prova la modifica nel browser (`npm run serve`) e, se tocca player o tasti, sul TV.
3. Aggiungi una riga in *Unreleased* nel [CHANGELOG](CHANGELOG.md).
4. Messaggi di commit brevi all'imperativo, per esempio `player: ricorda il ritardo dei sottotitoli`.

## Pubblicare una versione

Aggiorna il numero in `src/config.xml`, `src/js/core/util.js`, `package.json` e `package-lock.json`, sposta le voci di
*Unreleased* nel CHANGELOG e crea il tag `vX.Y.Z`. `npm run check` verifica che le versioni coincidano.
