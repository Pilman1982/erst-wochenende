// Rangliste pro Runde und Semesterwertung pro Person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bereinigeMitglieder, rangliste, semesterTabelle } from '../js/logik/wertung.js';

const team = (teamId, name, mitglieder, beigetretenMs = 0) => ({ teamId, name, mitglieder, beigetretenMs });
const fertig = (zeitMs, geloest = 5) => ({ fertig: true, zeitMs, geloestMs: Array(geloest).fill(1), letzteLoesungMs: 1, strafeMs: 0 });
const offen = (geloest, letzteLoesungMs) => ({ fertig: false, zeitMs: null, geloestMs: Array(geloest).fill(1), letzteLoesungMs, strafeMs: 0 });

test('bereinigeMitglieder: Person nur im zuerst beigetretenen Team, höchstens 3', () => {
  const t = bereinigeMitglieder([team('b', 'B', ['Anna', 'Luca'], 20), team('a', 'A', ['Anna', 'Mia', 'Noah', 'Lea'], 10)]);
  assert.deepEqual(t.find(x => x.teamId === 'a').mitglieder, ['Anna', 'Mia', 'Noah']);
  assert.deepEqual(t.find(x => x.teamId === 'b').mitglieder, ['Luca']);
  const gleich = bereinigeMitglieder([team('z', 'Z', ['Anna'], 5), team('y', 'Y', ['Anna'], 5)]);
  assert.deepEqual(gleich.find(x => x.teamId === 'y').mitglieder, ['Anna']);
  assert.deepEqual(gleich.find(x => x.teamId === 'z').mitglieder, []);
});

test('rangliste: gleiche Zeit, gleicher Rang; danach Rang 3', () => {
  const teams = [team('a', 'A', ['x']), team('b', 'B', ['y']), team('c', 'C', ['z']), team('d', 'D', ['w'])];
  const staende = { a: fertig(500), b: fertig(500), c: fertig(600), d: fertig(700) };
  const r = rangliste(teams, staende, 5);
  assert.deepEqual(r.map(x => [x.teamId, x.rang, x.punkte]), [['a', 1, 10], ['b', 1, 10], ['c', 3, 6], ['d', 4, 4]]);
});

test('rangliste: nicht fertige nach gelösten Etappen und Zeit der letzten Lösung', () => {
  const teams = [team('a', 'A', []), team('b', 'B', []), team('c', 'C', []), team('d', 'D', []), team('e', 'E', [])];
  const staende = { a: offen(3, 900), b: offen(3, 800), c: offen(2, 100), d: fertig(2000), e: offen(0, null) };
  const r = rangliste(teams, staende, 5);
  assert.deepEqual(r.map(x => x.teamId), ['d', 'b', 'a', 'c', 'e']);
  assert.deepEqual(r.map(x => x.punkte), [10, 2, 2, 1, 1]);
  assert.equal(r[1].geloest, 3);
});

test('rangliste: kein Team fertig', () => {
  const r = rangliste([team('a', 'A', []), team('b', 'B', [])], { a: offen(3, 1), b: offen(2, 1) }, 5);
  assert.deepEqual(r.map(x => x.punkte), [2, 1]);
  assert.ok(r.every(x => !x.fertig));
});

test('rangliste: Team ohne Stand zählt als 0 gelöst', () => {
  const r = rangliste([team('a', 'A', [])], {}, 5);
  assert.equal(r[0].geloest, 0);
  assert.equal(r[0].punkte, 1);
});

test('semesterTabelle: summiert, Fehlende mit 0, sortiert', () => {
  const runde1 = [{ mitglieder: ['Anna', 'Luca'], punkte: 10 }, { mitglieder: ['Mia'], punkte: 8 }];
  const runde2 = [{ mitglieder: ['Mia', 'Anna'], punkte: 6 }];
  const t = semesterTabelle(['Anna', 'Luca', 'Mia', 'Zoé', 'Ben'], [runde1, runde2]);
  assert.deepEqual(t, [
    { name: 'Anna', punkte: 16, runden: 2 },
    { name: 'Mia', punkte: 14, runden: 2 },
    { name: 'Luca', punkte: 10, runden: 1 },
    { name: 'Ben', punkte: 0, runden: 0 },
    { name: 'Zoé', punkte: 0, runden: 0 },
  ]);
});
