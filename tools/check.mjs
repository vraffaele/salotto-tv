#!/usr/bin/env node
// Controlli di coerenza del progetto (girano in CI e con `npm run check`):
//  - la versione è la stessa in config.xml, core/util.js, package.json e CHANGELOG.md
//  - ogni <script> di index.html esiste e ogni file in src/js è caricato
//  - nessun globale è dichiarato in due file diversi
//  - in style.css non ci sono graffe spaiate o dichiarazioni fuori da una regola
//  - nel repository non ci sono certificati o pacchetti firmati
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => fs.readFileSync(p, 'utf8');

// --- versione ---
const pkg = JSON.parse(read('package.json')).version;
const xml = read('src/config.xml');
const xmlVersion = (xml.match(/<widget[^>]*\sversion="([^"]+)"/) || [])[1];
const appVersion = (read('src/js/core/util.js').match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1];
const changelog = (read('CHANGELOG.md').match(/^## \[(\d+\.\d+\.\d+)\]/m) || [])[1];
const versions = { 'package.json': pkg, 'config.xml': xmlVersion, 'APP_VERSION': appVersion, 'CHANGELOG.md': changelog };
if (new Set(Object.values(versions)).size !== 1) {
  fail('versioni non allineate: ' + JSON.stringify(versions));
}
if (!/^\d+\.\d+\.\d+$/.test(xmlVersion || '')) fail('config.xml: la versione Tizen deve essere x.y.z');

// --- script caricati da index.html ---
function listJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listJs(p) : e.name.endsWith('.js') ? [p.split(path.sep).join('/')] : [];
  });
}
const html = read('src/index.html');
const loaded = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => 'src/' + m[1]);
const onDisk = listJs('src/js');
for (const f of loaded) if (!fs.existsSync(f)) fail(`index.html carica ${f}, che non esiste`);
for (const f of onDisk) if (!loaded.includes(f)) fail(`${f} non è caricato da index.html`);
if (loaded[loaded.length - 1] !== 'src/js/main.js') fail('js/main.js deve essere l\'ultimo script caricato');

// --- globali duplicati ---
const seen = new Map();
for (const f of loaded.filter((x) => fs.existsSync(x))) {
  const src = read(f);
  if (!/^'use strict';$/m.test(src)) fail(`${f}: manca 'use strict'`);
  for (const m of src.matchAll(/^(?:var|function)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (seen.has(m[1])) fail(`globale "${m[1]}" dichiarato sia in ${seen.get(m[1])} sia in ${f}`);
    else seen.set(m[1], f);
  }
}

// --- CSS: un pezzo di regola rimasto orfano fa scartare al browser, in silenzio, la regola che segue ---
const cssFile = 'src/css/style.css';
const css = read(cssFile).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
let depth = 0, prelude = '', line = 1;
for (const ch of css) {
  if (ch === '\n') line++;
  if (ch === '{') { depth++; prelude = ''; }
  else if (ch === '}') {
    if (depth === 0) fail(`${cssFile}:${line}: "}" senza la sua "{" (la regola successiva verrebbe ignorata)`);
    else depth--;
    prelude = '';
  } else if (ch === ';' && depth === 0) {
    if (!/^\s*@(import|charset|namespace)\b/.test(prelude)) fail(`${cssFile}:${line}: dichiarazione fuori da una regola: ${prelude.trim()}`);
    prelude = '';
  } else if (depth === 0) prelude += ch;
}
if (depth !== 0) fail(`${cssFile}: ${depth} "{" non chiuse`);

// --- file che non devono finire nel repository ---
let tracked;
try {
  tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
} catch {
  tracked = [];
}
const forbidden = /\.(p12|pfx|pem|key|jks|keystore|wgt)$|(^|\/)(profiles\.xml|\.salotto\.local\.json|ip-tv\.txt)$/i;
for (const f of tracked) if (forbidden.test(f)) fail(`file da non versionare: ${f}`);

if (errors.length) {
  console.error('✖ ' + errors.join('\n✖ '));
  process.exit(1);
}
console.log(`✔ controlli superati (versione ${xmlVersion}, ${loaded.length} script)`);
