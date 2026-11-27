// Firebase-Speicher: Einrichtung und Schnittstelle, soweit sie sich ohne Netz prüfen lassen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erstelleFirebaseStore, FIREBASE_VERSION } from '../js/store/firebase.js';
import { erstelleDemoStore } from '../js/store/demo.js';
import { fakeSpeicher } from './hilfen.js';

function falschesSdk() {
  const gesehen = { firestore: null };
  const leer = () => {};
  const module = {
    app: { getApps: () => [], initializeApp: config => ({ config }) },
    auth: { getAuth: () => ({ currentUser: null }), onAuthStateChanged: () => leer, signInWithEmailAndPassword: leer, signOut: leer },
    firestore: { initializeFirestore: (app, einstellungen) => { gesehen.firestore = einstellungen; return {}; } },
  };
  return { gesehen, lade: async name => module[name] };
}

const form = obj => Object.fromEntries(Object.entries(obj).sort().map(([k, v]) =>
  [k, typeof v === 'function' ? 'funktion' : v && typeof v === 'object' ? form(v) : typeof v]));

test('Firestore läuft über Long-Polling (Safari)', async () => {
  const { gesehen, lade } = falschesSdk();
  await erstelleFirebaseStore({ projectId: 'p', apiKey: 'k' }, { lade });
  assert.equal(gesehen.firestore.experimentalForceLongPolling, true);
  assert.equal(gesehen.firestore.ignoreUndefinedProperties, true);
});

test('index.html lädt genau die SDK-Version vor, die der Speicher benutzt', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const vorab = [...html.matchAll(/rel="modulepreload" href="https:\/\/www\.gstatic\.com\/firebasejs\/([\d.]+)\/firebase-(\w+)\.js"/g)];
  assert.deepEqual(vorab.map(m => m[2]).sort(), ['app', 'auth', 'firestore']);
  for (const m of vorab) assert.equal(m[1], FIREBASE_VERSION);
});

test('Gleiche Schnittstelle wie der Demo-Speicher', async () => {
  const { lade } = falschesSdk();
  const fb = await erstelleFirebaseStore({ projectId: 'p', apiKey: 'k' }, { lade });
  const demo = erstelleDemoStore({ speicher: fakeSpeicher(), kanal: null });
  const ohneModus = s => { const { modus, ...rest } = form(s); return rest; };
  assert.deepEqual(ohneModus(fb), ohneModus(demo));
  assert.equal(fb.modus, 'firebase');
});
