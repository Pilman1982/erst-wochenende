// Demo-Speicher: ganzer Ablauf einer Runde ohne Firebase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erstelleDemoStore } from '../js/store/demo.js';
import { fakeSpeicher, warte } from './hilfen.js';

const runde = JSON.parse(readFileSync(new URL('../beispiel/demo-runde.json', import.meta.url), 'utf8'));

function neu() {
  let uhr = 5_000_000;
  const store = erstelleDemoStore({ speicher: fakeSpeicher(), kanal: null, jetzt: () => uhr });
  return { store, tick: ms => { uhr += ms; } };
}

async function wirft(versprechen, code) {
  await assert.rejects(versprechen, e => e.code === code);
}

test('Leitung: nur mit Demo-Konto', async () => {
  const { store } = neu();
  await wirft(store.runden.liste(), 'verboten');
  await wirft(store.leitung.anmelden('demo@demo', 'falsch'), 'anmeldung');
  await store.leitung.anmelden('demo@demo', 'demo1234');
  let konto;
  store.leitung.beobachten(k => { konto = k; });
  await warte();
  assert.equal(konto.email, 'demo@demo');
});

test('Runden und Klassen speichern und lesen', async () => {
  const { store } = neu();
  await store.leitung.anmelden('demo@demo', 'demo1234');
  await store.runden.speichere(runde);
  assert.deepEqual(await store.runden.liste(), [{ id: runde.id, titel: runde.titel, semester: runde.semester }]);
  assert.deepEqual(await store.runden.lade(runde.id), runde);
  const id = await store.klassen.speichere({ name: 'HFd1', personen: ['Anna', 'Luca'] });
  await store.klassen.speichere({ id, name: 'HFd1 FS27', personen: ['Anna', 'Luca', 'Mia'] });
  assert.deepEqual(await store.klassen.liste(), [{ id, name: 'HFd1 FS27', personen: ['Anna', 'Luca', 'Mia'] }]);
});

test('Ganzer Ablauf einer Runde', async () => {
  const { store, tick } = neu();
  await store.leitung.anmelden('demo@demo', 'demo1234');
  const klasse = { id: 'k1', name: 'HFd1', personen: ['Anna', 'Luca', 'Mia'] };
  const code = await store.spiel.anlegen({ runde, klasse });
  assert.match(code, /^\d{6}$/);
  const spiel = await store.spiel.nachsehen(code);
  assert.equal(spiel.status, 'warten');
  assert.deepEqual(spiel.personen, klasse.personen);
  await wirft(store.spiel.handyInhalt(code), 'nochNicht');

  const a = await store.team.beitreten(code, { name: 'Die Saucen', mitglieder: ['Anna'] });
  await wirft(store.team.beitreten(code, { name: ' die saucen ', mitglieder: ['Luca'] }), 'nameVergeben');
  await wirft(store.team.beitreten(code, { name: 'X', mitglieder: ['Luca'] }), 'teamname');
  const b = await store.team.beitreten(code, { name: 'Brigade', mitglieder: ['Luca', 'Mia'] });
  assert.notEqual(a, b);
  assert.ok(a.length >= 20);
  await wirft(store.team.eingeben(code, a, { art: 'versuch', etappe: 0, stufe: 0, wert: '72' }), 'nochNicht');

  tick(1000);
  await store.spiel.starten(code);
  const inhalt = await store.spiel.handyInhalt(code);
  assert.equal(inhalt.etappen.length, 5);
  assert.ok(!JSON.stringify(inhalt).includes('"loesung"'));
  assert.equal((await store.spiel.nachsehen(code)).start, 5_001_000);

  tick(2000);
  await store.team.eingeben(code, a, { art: 'versuch', etappe: 0, stufe: 0, wert: '72' });
  let eingaben;
  store.leitung.eingabenBeobachten(code, l => { eingaben = l; });
  await warte();
  assert.equal(eingaben.length, 1);
  assert.equal(eingaben[0].schluessel, a);
  assert.equal(eingaben[0].wert, '72');
  assert.equal(eingaben[0].zeitMs, 5_003_000);

  let teams;
  store.leitung.teamsBeobachten(code, l => { teams = l; });
  await warte();
  assert.deepEqual(teams.map(t => t.name).sort(), ['Brigade', 'Die Saucen']);
  const teamA = teams.find(t => t.schluessel === a);
  assert.equal(teamA.beigetretenMs, 5_000_000);

  let eigener;
  store.team.beobachten(code, a, t => { eigener = t; });
  await store.leitung.schreibeStaende(code, [{ schluessel: a, stand: { aktuell: 1, anzahlEingaben: 1 } }], [{ teamId: teamA.teamId, name: 'Die Saucen' }]);
  await warte();
  assert.equal(eigener.stand.aktuell, 1);
  assert.deepEqual((await store.spiel.nachsehen(code)).rangliste, [{ teamId: teamA.teamId, name: 'Die Saucen' }]);
  assert.equal((await store.team.nachsehen(code, a)).stand.aktuell, 1);

  const neuerSchluessel = await store.leitung.teamUebertragen(code, a);
  await wirft(store.team.eingeben(code, a, { art: 'versuch', etappe: 1, stufe: 0, wert: [1, 3] }), 'verboten');
  await store.team.eingeben(code, neuerSchluessel, { art: 'versuch', etappe: 1, stufe: 0, wert: [1, 3] });
  const uebertragen = await store.team.nachsehen(code, neuerSchluessel);
  assert.equal(uebertragen.teamId, teamA.teamId);
  assert.equal(uebertragen.stand.aktuell, 1);
  assert.equal((await store.team.nachsehen(code, a)).ersetzt, true);
  await warte();
  assert.deepEqual(eingaben[1].wert, [1, 3]);

  await store.spiel.beenden(code);
  await wirft(store.team.eingeben(code, b, { art: 'versuch', etappe: 0, stufe: 0, wert: '1' }), 'beendet');
  await wirft(store.team.beitreten(code, { name: 'Zu spät', mitglieder: [] }), 'beendet');
  assert.ok((await store.spiel.nachsehen(code)).ende >= 5_003_000);
});

test('Unbekanntes Spiel', async () => {
  const { store } = neu();
  await wirft(store.team.beitreten('999999', { name: 'Team', mitglieder: [] }), 'nichtGefunden');
  assert.equal(await store.spiel.nachsehen('999999'), null);
});

test('Wertungen speichern, lesen, zurücksetzen', async () => {
  const { store } = neu();
  await store.leitung.anmelden('demo@demo', 'demo1234');
  await store.wertung.speichere('k1', '111111', { rundeId: 'r', titel: 'R', datum: 1, ergebnisse: [] });
  await store.wertung.speichere('k1', '222222', { rundeId: 's', titel: 'S', datum: 2, ergebnisse: [] });
  assert.deepEqual((await store.wertung.liste('k1')).map(e => e.code), ['111111', '222222']);
  await store.wertung.zuruecksetzen('k1');
  assert.deepEqual(await store.wertung.liste('k1'), []);
});
