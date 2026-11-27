// Antworten prüfen: Schreibweisen grosszügig, Ergebnis streng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalisiere, leseZahl, pruefeAntwort } from '../js/logik/antwort.js';

test('normalisiere: Umlaute, Akzente, Gross/Klein und Leerzeichen fallen zusammen', () => {
  assert.equal(normalisiere(' Käse '), normalisiere('KAESE'));
  assert.equal(normalisiere('Crème fraîche'), 'cremefraiche');
  assert.equal(normalisiere('Strasse'), normalisiere('Straße'));
  assert.equal(normalisiere(null), '');
});

test('leseZahl: Komma, Apostroph, Einheit und Vorzeichen', () => {
  assert.equal(leseZahl('Fr. 12,50'), 12.5);
  assert.equal(leseZahl("1'250"), 1250);
  assert.equal(leseZahl('-18 °C'), -18);
  assert.equal(leseZahl('12.5'), 12.5);
  assert.equal(leseZahl('abc'), null);
  assert.equal(leseZahl(''), null);
});

test('zahl: einer von mehreren Werten, mit Toleranz', () => {
  const zahl = { art: 'zahl', loesung: { werte: [7, 2], toleranz: 0 } };
  assert.ok(pruefeAntwort(zahl, '2'));
  assert.ok(pruefeAntwort(zahl, '7 °C'));
  assert.ok(!pruefeAntwort(zahl, '5'));
  assert.ok(pruefeAntwort({ art: 'zahl', loesung: { werte: [12.5], toleranz: 0.05 } }, '12.54'));
  assert.ok(!pruefeAntwort({ art: 'zahl', loesung: { werte: [12.5], toleranz: 0.05 } }, '12.6'));
});

test('text: Schreibvarianten gelten', () => {
  assert.ok(pruefeAntwort({ art: 'text', loesung: { werte: ['Mirepoix'] } }, ' mirepoix '));
  assert.ok(pruefeAntwort({ art: 'text', loesung: { werte: ['Käse'] } }, 'KAESE'));
  assert.ok(!pruefeAntwort({ art: 'text', loesung: { werte: ['Mirepoix'] } }, 'Mire'));
});

test('fehlerbild und mehrfach: Menge ohne Reihenfolge, genau', () => {
  assert.ok(pruefeAntwort({ art: 'fehlerbild', loesung: [1, 4] }, [4, 1]));
  assert.ok(pruefeAntwort({ art: 'fehlerbild', loesung: [1, 4] }, [4, 1, 4]));
  assert.ok(!pruefeAntwort({ art: 'fehlerbild', loesung: [1, 4] }, [1]));
  assert.ok(!pruefeAntwort({ art: 'mehrfach', loesung: [0, 2] }, [0, 1, 2]));
  assert.ok(pruefeAntwort({ art: 'mehrfach', loesung: [0, 2] }, [2, 0]));
});

test('zuordnen und reihenfolge: genau', () => {
  assert.ok(pruefeAntwort({ art: 'zuordnen', loesung: [1, 0, 1] }, [1, 0, 1]));
  assert.ok(!pruefeAntwort({ art: 'zuordnen', loesung: [1, 0, 1] }, [1, 0]));
  assert.ok(pruefeAntwort({ art: 'reihenfolge', daten: { elemente: ['A', 'B', 'C'] } }, ['A', 'B', 'C']));
  assert.ok(!pruefeAntwort({ art: 'reihenfolge', daten: { elemente: ['A', 'B', 'C'] } }, ['B', 'A', 'C']));
});

test('ungültige Eingaben ergeben false und werfen nie', () => {
  assert.ok(!pruefeAntwort({ art: 'text', loesung: { werte: ['x'] } }, null));
  assert.ok(!pruefeAntwort({ art: 'fehlerbild', loesung: [1] }, 'eins'));
  assert.ok(!pruefeAntwort({ art: 'zuordnen', loesung: [1] }, { a: 1 }));
  assert.ok(!pruefeAntwort({ art: 'unbekannt' }, 'x'));
  assert.ok(!pruefeAntwort({ art: 'zahl', loesung: { werte: [1], toleranz: 0 } }, 'nichts'));
});
