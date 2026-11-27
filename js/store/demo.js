// Demo-Speicher: alles im Browser (localStorage), mehrere Fenster sprechen über BroadcastChannel.
// Zum Ausprobieren und Testen ohne Firebase. Leitung im Demo-Modus: demo@demo / demo1234.
// Gleiche Schnittstelle wie firebase.js (siehe Bauplan, Task 7).
import { fehler, spielCode, zufallsKennung } from './gemeinsam.js';
import { oeffentlicherTeil } from '../logik/runde.js';
import { normalisiere } from '../logik/antwort.js';

export const DEMO_KONTO = { email: 'demo@demo', passwort: 'demo1234', uid: 'demo-leitung' };
export const TEAMNAME_MIN = 2;
export const TEAMNAME_MAX = 24;

/** Prüft einen Teamnamen und gibt ihn bereinigt zurück (beide Speicher). */
export function sauberName(name) {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (n.length < TEAMNAME_MIN || n.length > TEAMNAME_MAX || !normalisiere(n)) throw fehler('teamname');
  return n;
}

export function erstelleDemoStore({ speicher = globalThis.localStorage, kanal, jetzt = Date.now, name = 'erst-wochenende-demo' } = {}) {
  const P = name + ':';
  if (kanal === undefined && typeof BroadcastChannel !== 'undefined') kanal = new BroadcastChannel(name);

  const lies = (k, sonst = null) => { const v = speicher.getItem(P + k); return v === null ? sonst : JSON.parse(v); };
  const schreib = (k, v) => speicher.setItem(P + k, JSON.stringify(v));
  const entferne = k => speicher.removeItem(P + k);

  const hoerer = new Map();
  const rufe = thema => { for (const f of hoerer.get(thema) || []) Promise.resolve().then(f); };
  const melde = thema => { rufe(thema); kanal?.postMessage(thema); };
  if (kanal) kanal.onmessage = e => rufe(e.data);
  function beobachte(thema, lesen, cb) {
    let aktiv = true;
    const f = () => { if (aktiv) cb(lesen()); };
    if (!hoerer.has(thema)) hoerer.set(thema, new Set());
    hoerer.get(thema).add(f);
    Promise.resolve().then(f);
    return () => { aktiv = false; hoerer.get(thema)?.delete(f); };
  }

  const konto = () => lies('konto');
  const leitung = () => { const k = konto(); if (!k) throw fehler('verboten'); return k; };
  const spielVon = code => lies('spiel:' + code);
  const teamsVon = code => lies('teams:' + code, {});
  const mitSchluessel = code => Object.entries(teamsVon(code)).map(([schluessel, { beigetreten, ...t }]) => ({ schluessel, ...t, beigetretenMs: beigetreten }));
  const kopie = v => (v === null || v === undefined ? v : structuredClone(v));

  return {
    modus: 'demo',
    jetzt,
    async verbindungNeu() {},

    leitung: {
      beobachten: cb => beobachte('konto', () => { const k = konto(); return k ? { uid: k.uid, email: k.email } : null; }, cb),
      async anmelden(email, passwort) {
        if (String(email || '').trim().toLowerCase() !== DEMO_KONTO.email || passwort !== DEMO_KONTO.passwort) throw fehler('anmeldung');
        schreib('konto', { uid: DEMO_KONTO.uid, email: DEMO_KONTO.email });
        melde('konto');
      },
      async abmelden() { entferne('konto'); melde('konto'); },
      teamsBeobachten(code, cb) {
        leitung();
        return beobachte('teams:' + code, () => mitSchluessel(code), cb);
      },
      eingabenBeobachten(code, cb) {
        leitung();
        return beobachte('eingaben:' + code, () => lies('eingaben:' + code, []).map(e => ({ ...e, wert: JSON.parse(e.wert) })), cb);
      },
      async schreibeStaende(code, liste, rangliste) {
        leitung();
        const teams = teamsVon(code);
        for (const { schluessel, stand } of liste) if (teams[schluessel]) teams[schluessel].stand = kopie(stand);
        schreib('teams:' + code, teams);
        const s = spielVon(code);
        if (s && rangliste) { s.rangliste = kopie(rangliste); schreib('spiel:' + code, s); melde('spiel:' + code); }
        melde('teams:' + code);
      },
      async teamUebertragen(code, schluessel) {
        leitung();
        const teams = teamsVon(code);
        if (!teams[schluessel] || teams[schluessel].ersetzt) throw fehler('nichtGefunden');
        const neu = zufallsKennung(24);
        teams[neu] = { ...kopie(teams[schluessel]), ersetzt: false, uebertragen: true };
        teams[schluessel].ersetzt = true;
        schreib('teams:' + code, teams);
        melde('teams:' + code);
        return neu;
      },
    },

    runden: {
      async liste() {
        leitung();
        return Object.values(lies('runden', {})).map(r => ({ id: r.id, titel: r.titel, semester: r.semester }))
          .sort((a, b) => a.id.localeCompare(b.id, 'de'));
      },
      async lade(id) { leitung(); const r = lies('runden', {})[id]; if (!r) throw fehler('nichtGefunden'); return JSON.parse(r.json); },
      async speichere(runde) {
        leitung();
        const alle = lies('runden', {});
        alle[runde.id] = { id: runde.id, titel: runde.titel, semester: runde.semester, json: JSON.stringify(runde), hochgeladen: jetzt() };
        schreib('runden', alle);
      },
    },

    klassen: {
      async liste() { leitung(); return Object.values(lies('klassen', {})); },
      async speichere({ id, name, personen }) {
        leitung();
        const alle = lies('klassen', {});
        const k = id || 'k-' + zufallsKennung(8);
        alle[k] = { id: k, name: String(name).trim(), personen: [...personen] };
        schreib('klassen', alle);
        return k;
      },
    },

    spiel: {
      async anlegen({ runde, klasse }) {
        const k = leitung();
        let code; do { code = spielCode(); } while (spielVon(code));
        schreib('spiel:' + code, {
          code, status: 'warten', rundeId: runde.id, titel: runde.titel, klasseId: klasse.id, personen: [...klasse.personen],
          start: null, ende: null, hostUid: k.uid, erstellt: jetzt(), rangliste: [],
        });
        schreib('inhalt:' + code, oeffentlicherTeil(runde, zufallsKennung(16)));
        melde('spiel:' + code);
        return code;
      },
      async starten(code) {
        leitung();
        const s = spielVon(code);
        if (!s) throw fehler('nichtGefunden');
        if (s.status !== 'warten') return;
        s.status = 'laeuft'; s.start = jetzt();
        schreib('spiel:' + code, s); melde('spiel:' + code);
      },
      async beenden(code) {
        leitung();
        const s = spielVon(code);
        if (!s) throw fehler('nichtGefunden');
        if (s.status === 'beendet') return;
        s.status = 'beendet'; s.ende = jetzt();
        schreib('spiel:' + code, s); melde('spiel:' + code);
      },
      beobachten: (code, cb) => beobachte('spiel:' + code, () => spielVon(code), cb),
      async nachsehen(code) { return spielVon(code); },
      async handyInhalt(code) {
        const s = spielVon(code);
        if (!s) throw fehler('nichtGefunden');
        if (s.status === 'warten') throw fehler('nochNicht');
        return lies('inhalt:' + code);
      },
    },

    team: {
      async beitreten(code, { name, mitglieder }) {
        const s = spielVon(code);
        if (!s) throw fehler('nichtGefunden');
        if (s.status === 'beendet') throw fehler('beendet');
        const n = sauberName(name);
        const teams = teamsVon(code);
        if (Object.values(teams).some(t => normalisiere(t.name) === normalisiere(n))) throw fehler('nameVergeben');
        const schluessel = zufallsKennung(24);
        teams[schluessel] = { teamId: zufallsKennung(10), name: n, mitglieder: [...(mitglieder || [])], beigetreten: jetzt(), ersetzt: false, stand: null };
        schreib('teams:' + code, teams);
        melde('teams:' + code);
        return schluessel;
      },
      beobachten: (code, schluessel, cb) => beobachte('teams:' + code, () => kopie(teamsVon(code)[schluessel] ?? null), cb),
      async nachsehen(code, schluessel) { return kopie(teamsVon(code)[schluessel] ?? null); },
      async eingeben(code, schluessel, { art, etappe, stufe = 0, wert = null }) {
        const s = spielVon(code);
        if (!s) throw fehler('nichtGefunden');
        if (s.status === 'warten') throw fehler('nochNicht');
        if (s.status === 'beendet') throw fehler('beendet');
        const t = teamsVon(code)[schluessel];
        if (!t || t.ersetzt) throw fehler('verboten');
        const liste = lies('eingaben:' + code, []);
        liste.push({ id: zufallsKennung(20), schluessel, art, etappe, stufe, wert: JSON.stringify(wert), zeitMs: jetzt() });
        schreib('eingaben:' + code, liste);
        melde('eingaben:' + code);
      },
    },

    wertung: {
      async speichere(klasseId, code, eintrag) {
        leitung();
        const alle = lies('wertung:' + klasseId, {});
        alle[code] = { ...kopie(eintrag), code };
        schreib('wertung:' + klasseId, alle);
      },
      async liste(klasseId) {
        leitung();
        return Object.values(lies('wertung:' + klasseId, {})).sort((a, b) => a.datum - b.datum);
      },
      async zuruecksetzen(klasseId) { leitung(); entferne('wertung:' + klasseId); },
    },
  };
}
