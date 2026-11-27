// Schiedsrichter-Schleife des Laptops: alle Teams und Eingaben → Stände und Rangliste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { berechneAlles, geaenderte } from '../js/logik/leitung-schleife.js';
import { richtigeEingabe } from '../js/logik/runde.js';

const runde = JSON.parse(readFileSync(new URL('../beispiel/demo-runde.json', import.meta.url), 'utf8'));
const START = 1_000_000, S = 1000;
const spiel = { start: START, ende: null };
let nr = 0;
const ein = (schluessel, art, etappe, zeitS, wert, stufe = 0) => ({ id: 'x' + String(++nr).padStart(4, '0'), schluessel, art, etappe, stufe, wert, zeitMs: START + zeitS * S });
const richtig = (k, i, t) => ein(k, 'versuch', i, t, richtigeEingabe(runde.etappen[i]));
const team = (schluessel, teamId, name, mitglieder, beigetretenMs = 0, ersetzt = false) => ({ schluessel, teamId, name, mitglieder, beigetretenMs, ersetzt, stand: null });

test('Zwei Teams: Rangliste und Stände', () => {
  const teams = [team('kA', 'A', 'Alpha', ['Anna']), team('kB', 'B', 'Beta', ['Luca'])];
  const eingaben = [
    ...[0, 1, 2, 3, 4].map(i => richtig('kA', i, 10 * (i + 1))), ein('kA', 'code', 5, 60, 'PAUSE'),
    richtig('kB', 0, 5), ein('kB', 'versuch', 1, 20, [0]),
  ];
  const { staende, rangliste } = berechneAlles(runde, spiel, teams, eingaben);
  assert.equal(staende.get('kA').fertig, true);
  assert.equal(staende.get('kB').aktuell, 1);
  assert.equal(staende.get('kB').strafeMs, 60_000);
  assert.deepEqual(rangliste.map(r => [r.name, r.rang, r.punkte]), [['Alpha', 1, 10], ['Beta', 2, 1]]);
  assert.deepEqual(rangliste[0].mitglieder, ['Anna']);
});

test('Übertragenes Team behält Etappen und Strafen, zählt einmal', () => {
  const teams = [team('alt', 'A', 'Alpha', ['Anna'], 0, true), { ...team('neu', 'A', 'Alpha', ['Anna'], 0), uebertragen: true }];
  const eingaben = [richtig('alt', 0, 5), ein('alt', 'versuch', 1, 10, [2]), richtig('neu', 1, 30)];
  const { staende, rangliste } = berechneAlles(runde, spiel, teams, eingaben);
  assert.equal(staende.get('neu').aktuell, 2);
  assert.equal(staende.get('neu').strafeMs, 60_000);
  assert.deepEqual(staende.get('alt'), staende.get('neu'), 'beide Schlüssel zeigen denselben Stand');
  assert.equal(rangliste.length, 1);
});

test('Eingaben unbekannter Schlüssel zählen nicht', () => {
  const { staende } = berechneAlles(runde, spiel, [team('kA', 'A', 'Alpha', [])], [richtig('fremd', 0, 5)]);
  assert.equal(staende.get('kA').aktuell, 0);
});

test('Doppelt gewählte Person zählt nur im zuerst beigetretenen Team', () => {
  const teams = [team('kA', 'A', 'Alpha', ['Anna'], 10), team('kB', 'B', 'Beta', ['Anna', 'Luca'], 20)];
  const { rangliste } = berechneAlles(runde, spiel, teams, []);
  assert.deepEqual(rangliste.find(r => r.teamId === 'B').mitglieder, ['Luca']);
});

test('geaenderte: nur wirklich neue Stände', () => {
  const teams = [team('kA', 'A', 'Alpha', []), team('kB', 'B', 'Beta', [])];
  const { staende } = berechneAlles(runde, spiel, teams, [richtig('kA', 0, 5)]);
  teams[1].stand = staende.get('kB');
  assert.deepEqual(geaenderte(teams, staende).map(x => x.schluessel), ['kA']);
});

test('Ohne Start: alle Stände leer, Rangliste nach Name', () => {
  const { rangliste } = berechneAlles(runde, { start: null, ende: null }, [team('kB', 'B', 'Beta', []), team('kA', 'A', 'Alpha', [])], []);
  assert.deepEqual(rangliste.map(r => r.name), ['Alpha', 'Beta']);
});
