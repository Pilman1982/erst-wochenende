// Runden prüfen und der öffentliche Teil für die Handys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pruefeRunde, oeffentlicherTeil } from '../js/logik/runde.js';

const DEMO_PFAD = fileURLToPath(new URL('../beispiel/demo-runde.json', import.meta.url));
const demo = () => JSON.parse(readFileSync(DEMO_PFAD, 'utf8'));
const fehlerVon = r => pruefeRunde(r).fehler.join('\n');

test('Demo-Runde ist ohne Fehler und Hinweise', () => {
  assert.deepEqual(pruefeRunde(demo()), { fehler: [], hinweise: [] });
});

test('Pflichtfelder und Muster der Kennung', () => {
  const r = demo(); delete r.titel; r.id = 'Runde1';
  const f = fehlerVon(r);
  assert.match(f, /titel/); assert.match(f, /id/);
  const s = demo(); delete s.etappen[2].erklaerung;
  assert.match(fehlerVon(s), /Etappe 3.*erklaerung/);
});

test('Etappenzahl 4 bis 6', () => {
  const r = demo(); r.etappen = r.etappen.slice(0, 3);
  assert.match(fehlerVon(r), /Etappen/);
  const s = demo(); s.etappen = [...s.etappen, ...s.etappen.slice(0, 2)];
  assert.match(fehlerVon(s), /Etappen/);
});

test('Unbekannte Art, ungültige Lösung, Tipps', () => {
  const r = demo(); r.etappen[0].art = 'raten';
  assert.match(fehlerVon(r), /Etappe 1.*Art/);
  const s = demo(); s.etappen[1].loesung = [9];
  assert.match(fehlerVon(s), /Etappe 2.*Lösung/);
  const t = demo(); t.etappen[0].loesung.toleranz = -1;
  assert.match(fehlerVon(t), /Etappe 1.*Lösung/);
  const u = demo(); u.etappen[2].loesung = [0, 1];
  assert.match(fehlerVon(u), /Etappe 3.*Lösung/);
  const v = demo(); v.etappen[3].tipps = ['nur einer'];
  assert.match(fehlerVon(v), /Etappe 4.*Tipps/);
  const w = demo(); w.etappen[4].loesung.werte = [];
  assert.match(fehlerVon(w), /Etappe 5.*Lösung/);
});

test('Code muss sich aus den Stücken bilden lassen', () => {
  const r = demo(); r.schluss.codes = ['PAUSEN'];
  assert.match(fehlerVon(r), /Code/);
  const s = demo(); s.schluss.codes = [];
  assert.match(fehlerVon(s), /Code/);
});

test('Mindestens eine Angabe auf dem Beamer', () => {
  const r = demo(); r.etappen.forEach(e => { e.beamer = null; }); r.schluss.beamer = false;
  assert.match(fehlerVon(r), /Beamer/);
});

test('Ein Fach nur mit Begründung', () => {
  const r = demo(); r.etappen.forEach(e => { e.fach = 'KUT'; });
  assert.match(fehlerVon(r), /Fach/);
  r.einFach = 'KUT SW12 Exkursion';
  const e = pruefeRunde(r);
  assert.deepEqual(e.fehler, []);
  assert.match(e.hinweise.join(), /einFach/);
});

test('Öffentlicher Teil verrät keine Lösung', () => {
  const r = demo();
  const o = oeffentlicherTeil(r);
  const text = JSON.stringify(o);
  for (const verboten of ['"loesung"', '"tipps"', '"stueck"', '"erklaerung"', '"codes"', r.schluss.codes[0], r.schluss.hinweis]) {
    assert.ok(!text.includes(verboten), verboten);
  }
  // Beamer-Zeilen, die nicht auch auf dem Handy stehen (dort dürfen gleiche Zeilen vorkommen).
  for (const e of r.etappen) for (const z of e.beamer?.zeilen || []) {
    if (!JSON.stringify(e.daten).includes(JSON.stringify(z))) assert.ok(!text.includes(JSON.stringify(z)), z);
  }
  assert.equal(o.etappen.length, r.etappen.length);
  assert.equal(o.etappen[0].tippAnzahl, 2);
  assert.equal(o.schluss.hinweis, null);
});

test('Reihenfolge ist gemischt, fest und nie richtig', () => {
  const r = demo();
  const i = r.etappen.findIndex(e => e.art === 'reihenfolge');
  const a = oeffentlicherTeil(r).etappen[i].daten.elemente;
  const b = oeffentlicherTeil(r).etappen[i].daten.elemente;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, r.etappen[i].daten.elemente);
  assert.deepEqual([...a].sort(), [...r.etappen[i].daten.elemente].sort());
});

test('Prüfwerkzeug: Exit-Code 1 bei Fehlern, 0 ohne', () => {
  const ordner = mkdtempSync(join(tmpdir(), 'ew-'));
  const kaputt = join(ordner, 'kaputt.json');
  const r = demo(); r.etappen = r.etappen.slice(0, 2);
  writeFileSync(kaputt, JSON.stringify(r));
  const werkzeug = fileURLToPath(new URL('../werkzeug/pruefen.mjs', import.meta.url));
  assert.equal(spawnSync(process.execPath, [werkzeug, kaputt]).status, 1);
  assert.equal(spawnSync(process.execPath, [werkzeug, DEMO_PFAD]).status, 0);
});

test('Hinweis, wenn die Stücke den Code schon in der Reihenfolge der Etappen ergeben', () => {
  const r = demo();
  r.schluss.codes = [r.etappen.map(e => e.stueck).join('')];
  assert.match(pruefeRunde(r).hinweise.join(), /Reihenfolge der Etappen/);
  assert.deepEqual(pruefeRunde(demo()).hinweise, []);
});
