// Prüft Runden-Dateien vor dem Hochladen.
//   node werkzeug/pruefen.mjs <runde.json | ordner>
// Exit-Code 1, wenn mindestens eine Datei Fehler hat.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pruefeRunde } from '../js/logik/runde.js';

const ziel = process.argv[2];
if (!ziel) { console.error('Aufruf: node werkzeug/pruefen.mjs <runde.json | ordner>'); process.exit(2); }

const dateien = statSync(ziel).isDirectory()
  ? readdirSync(ziel).filter(n => n.endsWith('.json')).sort().map(n => join(ziel, n))
  : [ziel];

let mitFehlern = 0;
for (const datei of dateien) {
  let ergebnis;
  try { ergebnis = pruefeRunde(JSON.parse(readFileSync(datei, 'utf8'))); }
  catch (e) { ergebnis = { fehler: ['Datei nicht lesbar: ' + e.message], hinweise: [] }; }
  console.log(`${ergebnis.fehler.length ? '✗' : '✓'} ${datei}`);
  for (const f of ergebnis.fehler) console.log('   Fehler:  ' + f);
  for (const h of ergebnis.hinweise) console.log('   Hinweis: ' + h);
  if (ergebnis.fehler.length) mitFehlern++;
}
process.exit(mitFehlern ? 1 : 0);
