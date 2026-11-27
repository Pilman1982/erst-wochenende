import test from 'node:test';
import assert from 'node:assert/strict';
import { wartetAufUrteil, rueckmeldung } from '../js/logik/handy.js';

test('wartetAufUrteil: mehr gesendet als verarbeitet', () => {
  assert.equal(wartetAufUrteil(3, { anzahlEingaben: 2 }), true);
  assert.equal(wartetAufUrteil(2, { anzahlEingaben: 2 }), false);
  assert.equal(wartetAufUrteil(1, null), true);
  assert.equal(wartetAufUrteil(0, null), false);
});

test('rueckmeldung: richtig, falsch, falscher Code oder nichts', () => {
  const alt = { aktuell: 1, fehlversuche: [0, 0, 0], stuecke: ['P'], fertig: false };
  assert.deepEqual(rueckmeldung(alt, { ...alt, aktuell: 2, stuecke: ['P', 'A'] }), { art: 'richtig', stueck: 'A' });
  assert.deepEqual(rueckmeldung(alt, { ...alt, fehlversuche: [0, 1, 0] }), { art: 'falsch' });
  assert.deepEqual(rueckmeldung({ ...alt, aktuell: 2 }, { ...alt, aktuell: 2, fehlversuche: [0, 0, 1] }), { art: 'falscherCode' });
  assert.equal(rueckmeldung(alt, { ...alt }), null);
  assert.equal(rueckmeldung(null, alt), null);
});
