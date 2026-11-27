// Firebase-Speicher: Die Leitung meldet sich mit E-Mail und Passwort an (Firebase Auth), alle Daten liegen in
// Cloud Firestore. Die Handys melden sich nicht an: Ihr Ausweis ist ein geheimer Teamschlüssel, der zugleich die
// Kennung ihres Team-Dokuments ist. Wer was darf, steht in firestore.rules. Gleiche Schnittstelle wie demo.js.
// Zeiten gehen als Zahl (ms) an die Aufrufer; in Firestore sind es Zeitstempel des Servers.
import { fehler, spielCode, zufallsKennung } from './gemeinsam.js';
import { ausRest, restAdresse } from './rest.js';
import { oeffentlicherTeil } from '../logik/runde.js';
import { normalisiere } from '../logik/antwort.js';
import { sauberName } from './demo.js';

/** Version des Firebase JS SDK (modulare API). Nur hier ändern (und in index.html). */
export const FIREBASE_VERSION = '13.4.0';
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-`;

const AUTH_FEHLER = {
  'auth/invalid-email': 'anmeldung', 'auth/missing-email': 'anmeldung', 'auth/invalid-credential': 'anmeldung',
  'auth/invalid-login-credentials': 'anmeldung', 'auth/wrong-password': 'anmeldung', 'auth/user-not-found': 'anmeldung',
  'auth/user-disabled': 'anmeldung', 'auth/missing-password': 'anmeldung', 'auth/too-many-requests': 'zuViele',
  'auth/network-request-failed': 'netz', 'auth/timeout': 'netz', 'auth/quota-exceeded': 'limit',
};
const FIRESTORE_FEHLER = {
  'permission-denied': 'verboten', 'unauthenticated': 'verboten', 'not-found': 'nichtGefunden',
  'resource-exhausted': 'limit', 'unavailable': 'netz', 'deadline-exceeded': 'netz',
};
const istZeit = w => w != null && typeof w.toMillis === 'function';

function uebersetze(e) {
  if (e && typeof e.message === 'string' && e.message.startsWith('ew:')) return e;
  const roh = e && typeof e.code === 'string' ? e.code : '';
  const code = AUTH_FEHLER[roh] || FIRESTORE_FEHLER[roh] || 'allgemein';
  if (code === 'allgemein') console.error('ew: unerwarteter Fehler', e);
  return fehler(code, e);
}
async function versuche(aktion) {
  try { return await aktion(); } catch (e) { throw uebersetze(e); }
}

/**
 * config: die Angaben aus js/config.js. Das SDK wird erst hier geladen; der Demo-Modus berührt das Netz nie.
 * «lade» gibt es nur für Tests.
 */
export async function erstelleFirebaseStore(config, { lade = name => import(`${CDN}${name}.js`) } = {}) {
  let appSdk, authSdk, fs;
  try { [appSdk, authSdk, fs] = await Promise.all([lade('app'), lade('auth'), lade('firestore')]); }
  catch (e) { throw fehler('netz', e); }

  const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config);
  const auth = authSdk.getAuth(app);
  let db;
  // Long-Polling statt Streaming: Safari ab 26.4 hält gestreamte Antworten von Firestore zurück (wie Rabiosa).
  try { db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true, experimentalForceLongPolling: true }); }
  catch { db = fs.getFirestore(app); }

  const { doc, collection, getDoc, getDocs, setDoc, updateDoc, addDoc, onSnapshot, writeBatch, serverTimestamp } = fs;

  // ----- Pfade -----
  const leitungRef = () => doc(db, 'einstellungen', 'leitung');
  const rundeRef = id => doc(db, 'runden', String(id));
  const klasseRef = id => doc(db, 'klassen', String(id));
  const spielRef = code => doc(db, 'spiele', String(code));
  const inhaltRef = code => doc(db, 'spiele', String(code), 'inhalt', 'handy');
  const nameRef = (code, n) => doc(db, 'spiele', String(code), 'namen', n);
  const teamRef = (code, s) => doc(db, 'spiele', String(code), 'teams', String(s));
  const teamListe = code => collection(db, 'spiele', String(code), 'teams');
  const eingabeListe = code => collection(db, 'spiele', String(code), 'eingaben');
  const wertungListe = k => collection(db, 'wertungen', String(k), 'runden');

  // ----- Zeit: die Uhr des Geräts. Handys und Laptops stellen ihre Uhr übers Netz; eine Schätzung aus alten
  // Zeitstempeln (z. B. dem Start) wäre falsch, sobald eine Seite erst nach dem Start öffnet. -----
  const jetzt = () => Date.now();
  function mitZeiten(snap, felder) {
    const d = snap.data({ serverTimestamps: 'estimate' });
    for (const f of felder) if (istZeit(d[f])) d[f] = Math.round(d[f].toMillis());
    return d;
  }
  const spielAus = snap => ({ ...mitZeiten(snap, ['start', 'ende', 'erstellt']), code: snap.id });
  const teamAus = snap => mitZeiten(snap, ['beigetreten']);

  function lausche(ziel, lesen, cb) {
    let aktiv = true, vomServer = false, zuletzt;
    const stopp = onSnapshot(ziel, { includeMetadataChanges: true }, snap => {
      if (!snap.metadata.fromCache) vomServer = true;
      if (!aktiv || !vomServer) return;
      const wert = lesen(snap);
      const bild = JSON.stringify(wert);
      if (bild === zuletzt) return;
      zuletzt = bild;
      cb(wert);
    }, e => console.warn('ew: Beobachtung beendet', e));
    return () => { aktiv = false; stopp(); };
  }

  async function restLesen(pfad) {
    const abbruch = new AbortController();
    const frist = setTimeout(() => abbruch.abort(), 8000);
    try {
      const antwort = await fetch(restAdresse(config, pfad), { cache: 'no-store', signal: abbruch.signal });
      if (antwort.status === 404) return null;
      if (!antwort.ok) throw fehler('netz');
      return ausRest(await antwort.json());
    } catch (e) { throw e && e.code ? e : fehler('netz', e); }
    finally { clearTimeout(frist); }
  }

  /** Bei verweigertem Schreiben: Grund aus dem Stand des Spiels ablesen. */
  async function grundAusSpiel(code) {
    const s = await getDoc(spielRef(code)).catch(() => null);
    if (!s || !s.exists()) return fehler('nichtGefunden');
    const status = s.get('status');
    if (status === 'warten') return fehler('nochNicht');
    if (status === 'beendet') return fehler('beendet');
    return fehler('verboten');
  }

  // ----- Leitung -----
  let leitungStand;   // undefined = unbekannt, null = keine Leitung
  const leitungHoerer = new Set();
  const melde = stand => { leitungStand = stand; for (const f of [...leitungHoerer]) f(stand); };
  async function pruefeLeitung(user) {
    if (!user) { melde(null); return null; }
    try { await getDoc(leitungRef()); melde({ uid: user.uid, email: user.email }); return leitungStand; }
    catch { melde(null); return null; }
  }
  authSdk.onAuthStateChanged(auth, user => { pruefeLeitung(user); });
  let verbindetNeu = false;

  return {
    modus: 'firebase',
    jetzt,
    async verbindungNeu() {
      if (verbindetNeu) return;
      verbindetNeu = true;
      try { await fs.disableNetwork(db); } catch { /* war schon aus */ }
      try { await fs.enableNetwork(db); } finally { verbindetNeu = false; }
    },

    leitung: {
      beobachten(cb) {
        leitungHoerer.add(cb);
        if (leitungStand !== undefined) Promise.resolve().then(() => cb(leitungStand));
        return () => leitungHoerer.delete(cb);
      },
      async anmelden(email, passwort) {
        const cred = await versuche(() => authSdk.signInWithEmailAndPassword(auth, String(email).trim(), passwort));
        if (!(await pruefeLeitung(cred.user))) { await authSdk.signOut(auth); throw fehler('keineLeitung'); }
      },
      async abmelden() { await versuche(() => authSdk.signOut(auth)); },
      teamsBeobachten: (code, cb) => lausche(teamListe(code), snap => snap.docs.map(d => {
        const { beigetreten, ...t } = teamAus(d);
        return { schluessel: d.id, ...t, beigetretenMs: beigetreten };
      }), cb),
      eingabenBeobachten: (code, cb) => lausche(eingabeListe(code), snap => snap.docs.map(d => {
        const { zeit, wert, ...e } = mitZeiten(d, ['zeit']);
        let gelesen = null;
        try { gelesen = JSON.parse(wert); } catch { /* ungültig: zählt als falsch */ }
        return { id: d.id, ...e, wert: gelesen, zeitMs: zeit };
      }).filter(e => Number.isFinite(e.zeitMs)), cb),
      async schreibeStaende(code, liste, rangliste) {
        if (!liste.length && !rangliste) return;
        for (let i = 0; i < Math.max(liste.length, 1); i += 400) {
          const stapel = writeBatch(db);
          for (const { schluessel, stand } of liste.slice(i, i + 400)) stapel.update(teamRef(code, schluessel), { stand });
          if (i === 0 && rangliste) stapel.update(spielRef(code), { rangliste });
          await versuche(() => stapel.commit());
        }
      },
      async teamUebertragen(code, schluessel) {
        const alt = await versuche(() => getDoc(teamRef(code, schluessel)));
        if (!alt.exists() || alt.get('ersetzt')) throw fehler('nichtGefunden');
        const neu = zufallsKennung(24);
        const stapel = writeBatch(db);
        stapel.set(teamRef(code, neu), { ...alt.data(), ersetzt: false, uebertragen: true });
        stapel.update(teamRef(code, schluessel), { ersetzt: true });
        await versuche(() => stapel.commit());
        return neu;
      },
    },

    runden: {
      async liste() {
        const snap = await versuche(() => getDocs(collection(db, 'runden')));
        return snap.docs.map(d => ({ id: d.get('id'), titel: d.get('titel'), semester: d.get('semester') }))
          .sort((a, b) => a.id.localeCompare(b.id, 'de'));
      },
      async lade(id) {
        const snap = await versuche(() => getDoc(rundeRef(id)));
        if (!snap.exists()) throw fehler('nichtGefunden');
        return JSON.parse(snap.get('json'));
      },
      async speichere(runde) {
        await versuche(() => setDoc(rundeRef(runde.id), {
          id: runde.id, titel: runde.titel, semester: runde.semester, json: JSON.stringify(runde), hochgeladen: serverTimestamp(),
        }));
      },
    },

    klassen: {
      async liste() {
        const snap = await versuche(() => getDocs(collection(db, 'klassen')));
        return snap.docs.map(d => ({ id: d.id, name: d.get('name'), personen: d.get('personen') || [] }));
      },
      async speichere({ id, name, personen }) {
        const k = id || 'k-' + zufallsKennung(8);
        await versuche(() => setDoc(klasseRef(k), { name: String(name).trim(), personen: [...personen] }));
        return k;
      },
    },

    spiel: {
      async anlegen({ runde, klasse }) {
        let code;
        for (let i = 0; i < 10; i++) {
          code = spielCode();
          if (!(await versuche(() => getDoc(spielRef(code)))).exists()) break;
        }
        const stapel = writeBatch(db);
        stapel.set(spielRef(code), {
          status: 'warten', rundeId: runde.id, titel: runde.titel, klasseId: klasse.id, personen: [...klasse.personen],
          start: null, ende: null, hostUid: auth.currentUser?.uid ?? null, erstellt: serverTimestamp(), rangliste: [],
        });
        stapel.set(inhaltRef(code), { json: JSON.stringify(oeffentlicherTeil(runde, zufallsKennung(16))) });
        await versuche(() => stapel.commit());
        return code;
      },
      async starten(code) {
        const s = await versuche(() => getDoc(spielRef(code)));
        if (!s.exists()) throw fehler('nichtGefunden');
        if (s.get('status') !== 'warten') return;
        await versuche(() => updateDoc(spielRef(code), { status: 'laeuft', start: serverTimestamp() }));
      },
      async beenden(code) {
        const s = await versuche(() => getDoc(spielRef(code)));
        if (!s.exists()) throw fehler('nichtGefunden');
        if (s.get('status') === 'beendet') return;
        await versuche(() => updateDoc(spielRef(code), { status: 'beendet', ende: serverTimestamp() }));
      },
      beobachten: (code, cb) => lausche(spielRef(code), snap => (snap.exists() ? spielAus(snap) : null), cb),
      async nachsehen(code) {
        return restLesen('spiele/' + encodeURIComponent(String(code)));
      },
      async handyInhalt(code) {
        try {
          const snap = await getDoc(inhaltRef(code));
          if (!snap.exists()) throw fehler('nichtGefunden');
          return JSON.parse(snap.get('json'));
        } catch (e) {
          if (e && (e.code === 'permission-denied' || e.code === 'unauthenticated')) throw await grundAusSpiel(code);
          throw uebersetze(e);
        }
      },
    },

    team: {
      async beitreten(code, { name, mitglieder }) {
        const s = await versuche(() => getDoc(spielRef(code)));
        if (!s.exists()) throw fehler('nichtGefunden');
        if (s.get('status') === 'beendet') throw fehler('beendet');
        const n = sauberName(name);
        const schluesselName = normalisiere(n).slice(0, 40);
        if ((await versuche(() => getDoc(nameRef(code, schluesselName)))).exists()) throw fehler('nameVergeben');
        const schluessel = zufallsKennung(24);
        const stapel = writeBatch(db);
        stapel.set(nameRef(code, schluesselName), { zeit: serverTimestamp() });
        stapel.set(teamRef(code, schluessel), {
          teamId: zufallsKennung(10), name: n, mitglieder: [...(mitglieder || [])].slice(0, 3),
          beigetreten: serverTimestamp(), ersetzt: false, stand: null,
        });
        try { await stapel.commit(); }
        catch (e) {
          if ((await getDoc(nameRef(code, schluesselName)).catch(() => null))?.exists()) throw fehler('nameVergeben');
          if (e && e.code === 'permission-denied') throw await grundAusSpiel(code);
          throw uebersetze(e);
        }
        return schluessel;
      },
      beobachten: (code, schluessel, cb) => lausche(teamRef(code, schluessel), snap => (snap.exists() ? teamAus(snap) : null), cb),
      async nachsehen(code, schluessel) {
        const d = await restLesen(`spiele/${encodeURIComponent(String(code))}/teams/${encodeURIComponent(String(schluessel))}`);
        if (!d) return null;
        const { code: _id, ...team } = d;
        return team;
      },
      async eingeben(code, schluessel, { art, etappe, stufe = 0, wert = null }) {
        try {
          await addDoc(eingabeListe(code), { schluessel, art, etappe, stufe, wert: JSON.stringify(wert), zeit: serverTimestamp() });
        } catch (e) {
          if (e && (e.code === 'permission-denied' || e.code === 'unauthenticated')) throw await grundAusSpiel(code);
          throw uebersetze(e);
        }
      },
    },

    wertung: {
      async speichere(klasseId, code, eintrag) {
        await versuche(() => setDoc(doc(db, 'wertungen', String(klasseId), 'runden', String(code)), { ...eintrag, code }));
      },
      async liste(klasseId) {
        const snap = await versuche(() => getDocs(wertungListe(klasseId)));
        return snap.docs.map(d => d.data()).sort((a, b) => a.datum - b.datum);
      },
      async zuruecksetzen(klasseId) {
        const snap = await versuche(() => getDocs(wertungListe(klasseId)));
        for (let i = 0; i < snap.docs.length; i += 400) {
          const stapel = writeBatch(db);
          for (const d of snap.docs.slice(i, i + 400)) stapel.delete(d.ref);
          await versuche(() => stapel.commit());
        }
      },
    },
  };
}
