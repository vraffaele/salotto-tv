// Configurazione ESLint (flat config, ESLint 9).
//
// I file in src/js sono script classici caricati in ordine da index.html:
// condividono lo scope globale, senza bundler né moduli ES (il motore web dei
// Samsung 2018 è Chromium 56). Per questo i globali "dell'app" vengono ricavati
// leggendo le dichiarazioni di primo livello di ogni file: un file vede i
// globali degli altri, ma non i propri (così no-redeclare resta utile).
import fs from 'node:fs';
import path from 'node:path';
import js from '@eslint/js';
import globals from 'globals';

const JS_DIR = 'src/js';
const DECL = /^(?:var|function)\s+([A-Za-z_$][\w$]*)/gm;

function listJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return listJs(p);
    return e.name.endsWith('.js') ? [p] : [];
  });
}

const files = listJs(JS_DIR).map((p) => p.split(path.sep).join('/'));
const declared = new Map(
  files.map((f) => [f, [...fs.readFileSync(f, 'utf8').matchAll(DECL)].map((m) => m[1])])
);

function appGlobalsExcept(own) {
  const out = {};
  for (const [f, names] of declared) {
    if (f === own) continue;
    for (const n of names) out[n] = 'writable';
  }
  return out;
}

// API presenti nei browser moderni ma NON su Chromium 56 (Tizen 4.0).
const MODERN_METHODS = [
  'finally', 'allSettled', 'any', 'padStart', 'padEnd', 'flat', 'flatMap',
  'fromEntries', 'matchAll', 'replaceAll', 'trimStart', 'trimEnd', 'at'
];

export default [
  { ignores: ['build/**', 'dist/**', 'node_modules/**', 'src/lib/**'] },

  {
    ...js.configs.recommended,
    files: ['src/js/**/*.js']
  },
  {
    files: ['src/js/**/*.js'],
    languageOptions: {
      // Sintassi ES5: lo stile del progetto e il sottoinsieme sicuro per Chromium 56.
      ecmaVersion: 5,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        Promise: 'readonly',
        tizen: 'readonly',
        pako: 'readonly',
        qrcode: 'readonly',
        Uint8Array: 'readonly',
        TextDecoder: 'readonly',
        webapis: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-implicit-globals': 'off',
      'no-redeclare': ['error', { builtinGlobals: false }],
      strict: ['error', 'global'],
      eqeqeq: ['error', 'smart'],
      'no-restricted-syntax': [
        'error',
        {
          selector: `CallExpression > MemberExpression.callee[property.name=/^(${MODERN_METHODS.join('|')})$/]`,
          message: 'Metodo non disponibile su Chromium 56 (Samsung Tizen 2018).'
        },
        {
          selector: 'MemberExpression[property.name="isIntersecting"]',
          message: 'isIntersecting non esiste su Chromium 56: usa intersectionRatio > 0.'
        }
      ],
      'no-restricted-globals': [
        'error',
        { name: 'structuredClone', message: 'Non disponibile su Chromium 56.' },
        { name: 'AbortController', message: 'Non disponibile su Chromium 56.' },
        { name: 'queueMicrotask', message: 'Non disponibile su Chromium 56.' },
        { name: 'globalThis', message: 'Non disponibile su Chromium 56.' }
      ]
    }
  },

  // Un blocco per file: globali degli altri file, non i propri.
  ...files.map((f) => ({
    files: [f],
    languageOptions: { globals: appGlobalsExcept(f) }
  })),

  // Strumenti di sviluppo (Node moderno).
  {
    ...js.configs.recommended,
    files: ['eslint.config.mjs', 'tools/**/*.mjs']
  },
  {
    files: ['eslint.config.mjs', 'tools/**/*.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node }
  }
];
