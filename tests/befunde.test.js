// Befunde der Abschlussprüfung: je ein Test, der den Fehler zeigt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erstelleFirebaseStore } from '../js/store/firebase.js';
import { berechneAlles, geaenderte, gleich, wertungsEintrag } from '../js/logik/leitung-schleife.js';
import { oeffentlicherTeil, richtigeEingabe } from '../js/logik/runde.js';
import { heileGesendet } from '../js/logik/handy.js';

const runde = JSON.parse(readFileSync(new URL('../beispiel/demo-runde.json', import.meta.url), 'utf8'));

function falschesSdk() {
  const leer = () => {};
  return async name => ({
    app: { getApps: () => [], initializeApp: config => ({ config }) },
    auth: { getAuth: () => ({ currentUser: null }), onAuthStateChanged: () => leer },
    firestore: { initializeFirestore: () => ({}) },
  })[name];
}

test('C1: Die Uhr des Handys springt nicht auf den Start zurück, wenn es spät nachsieht', async () => {
  const store = await erstelleFirebaseStore({ projectId: 'p', apiKey: 'k' }, { lade: falschesSdk() });
  const vorZehnMinuten = new Date(Date.now() - 600_000).toISOString();
  const altFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ name: 'x/spiele/123456', fields: { status: { stringValue: 'laeuft' }, start: { timestampValue: vorZehnMinuten } } }) });
  try { await store.spiel.nachsehen('123456'); } finally { globalThis.fetch = altFetch; }
  assert.ok(Math.abs(store.jetzt() - Date.now()) < 5000, 'jetzt() bleibt bei der Uhr des Geräts');
});

test('C2: Gleiche Stände mit anderer Reihenfolge der Felder gelten als gleich', () => {
  assert.ok(gleich({ a: 1, b: { x: 1, y: [1, { p: 1, q: 2 }] } }, { b: { y: [1, { q: 2, p: 1 }], x: 1 }, a: 1 }));
  assert.ok(!gleich({ a: 1 }, { a: 2 }));
  const teams = [{ schluessel: 'k', teamId: 'A', name: 'A', mitglieder: [], beigetretenMs: 0, ersetzt: false, stand: null }];
  const { staende } = berechneAlles(runde, { start: 1, ende: null }, teams, []);
  const s = staende.get('k');
  teams[0].stand = Object.fromEntries(Object.entries(s).sort(([x], [y]) => (x < y ? -1 : 1)));   // wie Firestore: sortiert
  assert.deepEqual(geaenderte(teams, staende), []);
});

test('I3: Ein fremdes Handy mit der teamId eines anderen Teams zählt nicht', () => {
  const START = 1_000_000;
  const teams = [
    { schluessel: 'echt', teamId: 'A', name: 'Alpha', mitglieder: ['Anna'], beigetretenMs: 10, ersetzt: false, stand: null },
    { schluessel: 'boese', teamId: 'A', name: 'Fake', mitglieder: ['Ben'], beigetretenMs: 20, ersetzt: false, stand: null },
  ];
  const eingaben = [
    { id: 'e1', schluessel: 'boese', art: 'versuch', etappe: 0, stufe: 0, wert: 'falsch', zeitMs: START + 1000 },
    { id: 'e2', schluessel: 'boese', art: 'tipp', etappe: 0, stufe: 1, wert: null, zeitMs: START + 2000 },
  ];
  const { staende, rangliste } = berechneAlles(runde, { start: START, ende: null }, teams, eingaben);
  assert.equal(staende.get('echt').strafeMs, 0);
  assert.ok(!staende.has('boese'), 'das fremde Dokument bekommt keinen Stand (keine Tipps)');
  assert.deepEqual(rangliste.map(r => [r.name, r.mitglieder]), [['Alpha', ['Anna']]]);
});

test('I3: Ein von der Leitung übertragenes Dokument zählt weiter', () => {
  const START = 1_000_000;
  const teams = [
    { schluessel: 'alt', teamId: 'A', name: 'Alpha', mitglieder: [], beigetretenMs: 10, ersetzt: true, stand: null },
    { schluessel: 'neu', teamId: 'A', name: 'Alpha', mitglieder: [], beigetretenMs: 10, ersetzt: false, uebertragen: true, stand: null },
  ];
  const eingaben = [{ id: 'e1', schluessel: 'neu', art: 'versuch', etappe: 0, stufe: 0, wert: richtigeEingabe(runde.etappen[0]), zeitMs: START + 1000 }];
  const { staende } = berechneAlles(runde, { start: START, ende: null }, teams, eingaben);
  assert.equal(staende.get('neu').aktuell, 1);
});

test('I5: Der Zähler «gesendet» heilt sich, wenn lange kein Urteil kommt', () => {
  assert.equal(heileGesendet(5, { anzahlEingaben: 3 }, 60_000), 3);
  assert.equal(heileGesendet(5, { anzahlEingaben: 3 }, 10_000), 5, 'kurz nach dem Senden: noch warten');
  assert.equal(heileGesendet(3, { anzahlEingaben: 3 }, 60_000), 3);
  assert.equal(heileGesendet(2, null, 60_000), 0);
});

test('I6: Der Wertungs-Eintrag ist aus Runde, Spiel und Rangliste bestimmt', () => {
  const rl = [{ teamId: 'A', name: 'Alpha', mitglieder: ['Anna'], rang: 1, punkte: 10, fertig: true, zeitMs: 5, geloest: 5, strafeMs: 0 }];
  const a = wertungsEintrag(runde, { ende: 99 }, rl);
  assert.deepEqual(a, { rundeId: runde.id, titel: runde.titel, datum: 99, ergebnisse: [{ name: 'Alpha', mitglieder: ['Anna'], rang: 1, punkte: 10, fertig: true, zeitMs: 5, geloest: 5 }] });
  assert.ok(!gleich(a, wertungsEintrag(runde, { ende: 99 }, [{ ...rl[0], punkte: 8, rang: 2 }])));
});

test('I7: Die Mischung der Reihenfolge hängt von einem Geheimnis ab', () => {
  const i = runde.etappen.findIndex(e => e.art === 'reihenfolge');
  const ergebnisse = new Set(Array.from({ length: 12 }, (_, n) => JSON.stringify(oeffentlicherTeil(runde, 'geheim' + n).etappen[i].daten.elemente)));
  assert.ok(ergebnisse.size > 1);
  assert.deepEqual(oeffentlicherTeil(runde, 'x').etappen[i].daten.elemente, oeffentlicherTeil(runde, 'x').etappen[i].daten.elemente);
});
