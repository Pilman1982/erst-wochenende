// Schiedsrichter: rechnet den Stand eines Teams vollständig aus allen seinen Eingaben.
// Reine Funktion ohne Uhr und Speicher. Gleiche Eingaben ergeben in jeder Reihenfolge denselben Stand,
// darum kann der Laptop nach einem Neuladen einfach neu rechnen.
import { FALSCHER_CODE_MS, FEHLVERSUCH_MS, SPERRE_MS, TIPP_MS } from './regeln.js';
import { normalisiere, pruefeAntwort } from './antwort.js';

const nachZeit = (a, b) => a.zeitMs - b.zeitMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * @param runde  volle Runde (mit Lösungen)
 * @param zeiten { startMs, endeMs|null }
 * @param eingaben [{ id, art: 'versuch'|'tipp'|'code', etappe, stufe, wert, zeitMs }] eines Teams
 */
export function werteTeam(runde, { startMs, endeMs = null }, eingaben) {
  const n = runde.etappen.length;
  const s = {
    aktuell: 0, geloestMs: [], stuecke: [], tipps: {},
    fehlversuche: Array(n + 1).fill(0),
    strafeMs: 0, gesperrtBisMs: null,
    fertig: false, fertigMs: null, zeitMs: null,
    letzteLoesungMs: null, anzahlEingaben: 0,
  };
  const eindeutig = [...new Map((eingaben || []).map(e => [e.id, e])).values()].sort(nachZeit);
  s.anzahlEingaben = eindeutig.length;

  const gesperrt = t => s.gesperrtBisMs !== null && t < s.gesperrtBisMs;
  const falsch = (t, index, strafe) => {
    s.fehlversuche[index]++;
    s.strafeMs += strafe;
    s.gesperrtBisMs = t + SPERRE_MS;
  };

  for (const e of eindeutig) {
    const t = e.zeitMs;
    if (s.fertig || t < startMs || (endeMs !== null && t > endeMs)) continue;
    if (e.art === 'versuch') {
      if (s.aktuell >= n || e.etappe !== s.aktuell || gesperrt(t)) continue;
      const etappe = runde.etappen[s.aktuell];
      if (pruefeAntwort(etappe, e.wert)) {
        s.geloestMs.push(t);
        s.stuecke.push(etappe.stueck);
        s.letzteLoesungMs = t;
        s.aktuell++;
      } else falsch(t, s.aktuell, FEHLVERSUCH_MS);
    } else if (e.art === 'tipp') {
      if (s.aktuell >= n || e.etappe !== s.aktuell) continue;
      const stufe = e.stufe, schluessel = `${e.etappe}-${stufe}`;
      if (stufe !== 1 && stufe !== 2) continue;
      if (s.tipps[schluessel] !== undefined) continue;
      if (stufe === 2 && s.tipps[`${e.etappe}-1`] === undefined) continue;
      s.tipps[schluessel] = runde.etappen[e.etappe].tipps[stufe - 1];
      s.strafeMs += TIPP_MS[stufe - 1];
    } else if (e.art === 'code') {
      if (s.aktuell < n || gesperrt(t)) continue;
      const eingabe = normalisiere(e.wert);
      if (eingabe && runde.schluss.codes.some(c => normalisiere(c) === eingabe)) {
        s.fertig = true;
        s.fertigMs = t;
      } else falsch(t, n, FALSCHER_CODE_MS);
    }
  }
  if (s.fertig) s.zeitMs = s.fertigMs - startMs + s.strafeMs;
  return s;
}
