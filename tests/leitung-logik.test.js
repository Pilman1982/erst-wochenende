import test from 'node:test';
import assert from 'node:assert/strict';
import { leseKlassenliste } from '../js/logik/klassenliste.js';

test('leseKlassenliste: eine Person pro Zeile, getrimmt, ohne Leerzeilen', () => {
  assert.deepEqual(leseKlassenliste('  Anna \n\nLuca M.\r\n Mia\n'), ['Anna', 'Luca M.', 'Mia']);
  assert.deepEqual(leseKlassenliste(''), []);
});

test('leseKlassenliste: doppelte Namen sind ein Fehler', () => {
  assert.throws(() => leseKlassenliste('Anna\nanna'), e => e.code === 'doppelt' && e.wert === 'anna');
});
