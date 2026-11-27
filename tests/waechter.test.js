import test from 'node:test';
import assert from 'node:assert/strict';
import { naechsterCheck, NACHSEHEN_MS } from '../js/logik/waechter.js';

const basis = { sichtbar: true, status: 'laeuft', wartetAufUrteil: false, letzteAenderungMs: 0, jetztMs: 0, aufgewacht: false };

test('Aufwachen (Bildschirm an, Netz zurück): sofort nachsehen', () => {
  assert.equal(naechsterCheck({ ...basis, aufgewacht: true }), 0);
  assert.equal(naechsterCheck({ ...basis, status: 'beendet', aufgewacht: true }), 0);
});

test('Während die Runde läuft: spätestens 10 s nach der letzten Änderung', () => {
  assert.equal(NACHSEHEN_MS, 10_000);
  assert.equal(naechsterCheck({ ...basis, letzteAenderungMs: 0, jetztMs: 4000 }), 6000);
  assert.equal(naechsterCheck({ ...basis, letzteAenderungMs: 0, jetztMs: 25_000 }), 0);
  assert.equal(naechsterCheck({ ...basis, status: 'warten', jetztMs: 0 }), 10_000);
});

test('Wartet auf ein Urteil: 10 s', () => {
  assert.equal(naechsterCheck({ ...basis, wartetAufUrteil: true, letzteAenderungMs: 0, jetztMs: 0 }), 10_000);
  assert.equal(naechsterCheck({ ...basis, status: 'beendet', wartetAufUrteil: true }), 10_000);
});

test('Beendet ohne offenes Urteil oder unsichtbar: nicht nachsehen', () => {
  assert.equal(naechsterCheck({ ...basis, status: 'beendet' }), null);
  assert.equal(naechsterCheck({ ...basis, sichtbar: false }), null);
});
