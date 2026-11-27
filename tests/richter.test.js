// Schiedsrichter: rechnet den Stand eines Teams immer vollständig aus seinen Eingaben.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { werteTeam } from '../js/logik/richter.js';
import { richtigeEingabe } from '../js/logik/runde.js';

const runde = JSON.parse(readFileSync(new URL('../beispiel/demo-runde.json', import.meta.url), 'utf8'));
const START = 1_000_000;
const S = 1000;
const zeiten = { startMs: START, endeMs: null };
let nr = 0;
const ein = (art, etappe, zeitS, wert, stufe = 0) => ({ id: 'e' + String(++nr).padStart(4, '0'), art, etappe, stufe, wert, zeitMs: START + zeitS * S });
const richtig = (i, zeitS) => ein('versuch', i, zeitS, richtigeEingabe(runde.etappen[i]));
const alleRichtig = () => runde.etappen.map((_, i) => richtig(i, 60 * (i + 1)));

test('richtiger Durchlauf ohne Fehler', () => {
  const s = werteTeam(runde, zeiten, [...alleRichtig(), ein('code', 5, 400, 'Pause')]);
  assert.equal(s.fertig, true);
  assert.equal(s.zeitMs, 400 * S);
  assert.equal(s.strafeMs, 0);
  assert.equal(s.aktuell, 5);
  assert.deepEqual(s.stuecke, ['S', 'U', 'P', 'E', 'A']);
  assert.equal(s.letzteLoesungMs, START + 300 * S);
  assert.equal(s.anzahlEingaben, 6);
});

test('Fehlversuch: Strafe und Sperre von 15 Sekunden', () => {
  const s = werteTeam(runde, zeiten, [ein('versuch', 0, 10, '70'), richtig(0, 15)]);
  assert.equal(s.strafeMs, 60_000);
  assert.equal(s.aktuell, 0, 'Versuch in der Sperre zählt nicht, auch wenn er richtig ist');
  assert.deepEqual(s.fehlversuche.slice(0, 1), [1]);
  const t = werteTeam(runde, zeiten, [ein('versuch', 0, 10, '70'), richtig(0, 25)]);
  assert.equal(t.aktuell, 1);
  assert.equal(t.gesperrtBisMs, START + 25 * S, 'Sperre lief bis 10 s + 15 s');
});

test('Durchprobieren in der Sperre bringt nichts und kostet nichts', () => {
  const versuche = [ein('versuch', 0, 10, '1'), ...[11, 12, 13, 14].map(t => ein('versuch', 0, t, String(t)))];
  const s = werteTeam(runde, zeiten, versuche);
  assert.equal(s.strafeMs, 60_000);
  assert.equal(s.fehlversuche[0], 1);
});

test('Tipps: Stufe 2 erst nach Stufe 1, jede Stufe nur einmal', () => {
  const nurZwei = werteTeam(runde, zeiten, [ein('tipp', 0, 5, null, 2)]);
  assert.equal(nurZwei.strafeMs, 0);
  assert.deepEqual(nurZwei.tipps, {});
  const doppelt = werteTeam(runde, zeiten, [ein('tipp', 0, 5, null, 1), ein('tipp', 0, 6, null, 1)]);
  assert.equal(doppelt.strafeMs, 120_000);
  assert.deepEqual(doppelt.tipps, { '0-1': runde.etappen[0].tipps[0] });
  const beide = werteTeam(runde, zeiten, [ein('tipp', 0, 5, null, 1), ein('tipp', 0, 6, null, 2)]);
  assert.equal(beide.strafeMs, 360_000);
  assert.equal(beide.tipps['0-2'], runde.etappen[0].tipps[1]);
});

test('Tipp und Versuch für eine spätere Etappe zählen nicht', () => {
  const s = werteTeam(runde, zeiten, [richtig(2, 5), ein('tipp', 3, 6, null, 1)]);
  assert.equal(s.aktuell, 0);
  assert.equal(s.strafeMs, 0);
});

test('Code: erst nach der letzten Etappe, falscher Code kostet 2 Minuten', () => {
  const zuFrueh = werteTeam(runde, zeiten, [ein('code', 5, 5, 'PAUSE')]);
  assert.equal(zuFrueh.fertig, false);
  const falsch = werteTeam(runde, zeiten, [...alleRichtig(), ein('code', 5, 400, 'SPAUE'), ein('code', 5, 420, 'pause')]);
  assert.equal(falsch.fertig, true);
  assert.equal(falsch.strafeMs, 120_000);
  assert.equal(falsch.fehlversuche[5], 1);
  assert.equal(falsch.zeitMs, 420 * S + 120_000);
});

test('Eingaben vor dem Start und nach dem Ende zählen nicht', () => {
  const s = werteTeam(runde, { startMs: START, endeMs: START + 100 * S }, [ein('versuch', 0, -5, '72'), ein('versuch', 0, 10, '1'), richtig(0, 150)]);
  assert.equal(s.aktuell, 0);
  assert.equal(s.strafeMs, 60_000);
  assert.equal(s.anzahlEingaben, 3);
});

test('Nach «fertig» zählt nichts mehr', () => {
  const s = werteTeam(runde, zeiten, [...alleRichtig(), ein('code', 5, 400, 'pause'), ein('tipp', 4, 410, null, 1)]);
  assert.equal(s.strafeMs, 0);
});

test('Gleiche Eingaben gemischt und doppelt ergeben denselben Stand', () => {
  const eingaben = [ein('versuch', 0, 10, '70'), richtig(0, 30), ein('tipp', 1, 40, null, 1), richtig(1, 50), richtig(2, 70), richtig(3, 90), richtig(4, 95)];
  const a = werteTeam(runde, zeiten, eingaben);
  const b = werteTeam(runde, zeiten, [...eingaben].reverse().concat(eingaben.slice(0, 3)));
  assert.deepEqual(b, a);
  assert.equal(a.anzahlEingaben, eingaben.length);
});

test('Gleiche Zeit: die kleinere Kennung zuerst', () => {
  const a = { id: 'a', art: 'versuch', etappe: 0, stufe: 0, wert: '1', zeitMs: START + 10 * S };
  const b = { id: 'b', art: 'versuch', etappe: 0, stufe: 0, wert: '72', zeitMs: START + 10 * S };
  assert.equal(werteTeam(runde, zeiten, [b, a]).aktuell, 0, 'a (falsch) kommt zuerst und sperrt b');
});
