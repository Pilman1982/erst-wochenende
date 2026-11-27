// Schiedsrichter-Schleife des Laptops: aus allen Teams und Eingaben die Stände und die Rangliste.
import { werteTeam } from './richter.js';
import { bereinigeMitglieder, rangliste as bildeRangliste } from './wertung.js';

/**
 * @param runde volle Runde
 * @param spiel { start, ende } in ms (start null = noch nicht gestartet)
 * @param teams [{ schluessel, teamId, name, mitglieder, beigetretenMs, ersetzt, stand }]
 * @param eingaben [{ id, schluessel, art, etappe, stufe, wert, zeitMs }]
 * @returns { staende: Map<schluessel, Stand>, rangliste }
 */
export function berechneAlles(runde, spiel, alleTeams, eingaben) {
  const teams = gueltigeTeams(alleTeams);
  const teamVon = new Map(teams.map(t => [t.schluessel, t.teamId]));
  const proTeam = new Map();
  for (const e of eingaben) {
    const id = teamVon.get(e.schluessel);
    if (id === undefined) continue;
    if (!proTeam.has(id)) proTeam.set(id, []);
    proTeam.get(id).push(e);
  }
  const zeiten = { startMs: Number.isFinite(spiel.start) ? spiel.start : Infinity, endeMs: Number.isFinite(spiel.ende) ? spiel.ende : null };
  const staendeProTeam = new Map();
  for (const id of new Set(teams.map(t => t.teamId))) staendeProTeam.set(id, werteTeam(runde, zeiten, proTeam.get(id) || []));

  const staende = new Map(teams.map(t => [t.schluessel, staendeProTeam.get(t.teamId)]));

  // Jedes Team einmal: das aktive Dokument (nicht ersetzt), sonst das erste.
  const eindeutig = new Map();
  for (const t of teams) if (!eindeutig.has(t.teamId) || (eindeutig.get(t.teamId).ersetzt && !t.ersetzt)) eindeutig.set(t.teamId, t);
  const bereinigt = bereinigeMitglieder([...eindeutig.values()].map(t => ({ teamId: t.teamId, name: t.name, mitglieder: t.mitglieder, beigetretenMs: t.beigetretenMs ?? 0 })));
  return { staende, rangliste: bildeRangliste(bereinigt, staendeProTeam, runde.etappen.length) };
}

/**
 * Pro teamId zählt das zuerst beigetretene Dokument, dazu nur Dokumente, die die Leitung beim Übertragen angelegt
 * hat (uebertragen: true; das kann ein Handy nach den Regeln nicht setzen). Ein Handy, das die öffentliche teamId
 * eines anderen Teams übernimmt, zählt damit nicht.
 */
export function gueltigeTeams(teams) {
  const erste = new Map();
  for (const t of [...teams].sort((a, b) => (a.beigetretenMs ?? 0) - (b.beigetretenMs ?? 0) || (a.schluessel < b.schluessel ? -1 : 1))) {
    if (!t.uebertragen && !erste.has(t.teamId)) erste.set(t.teamId, t.schluessel);
  }
  return teams.filter(t => t.uebertragen || erste.get(t.teamId) === t.schluessel);
}

/** Text eines Werts mit sortierten Schlüsseln: Firestore liefert Felder sortiert zurück, die Logik nicht. */
function stabil(v) {
  if (Array.isArray(v)) return '[' + v.map(stabil).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stabil(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}

/** Gleicher Inhalt, egal in welcher Reihenfolge die Felder stehen. */
export const gleich = (a, b) => stabil(a) === stabil(b);

/** Nur die Stände, die sich gegenüber dem gespeicherten Stand des Teams geändert haben. */
export function geaenderte(teams, staende) {
  return teams
    .filter(t => staende.has(t.schluessel) && !gleich(t.stand ?? null, staende.get(t.schluessel)))
    .map(t => ({ schluessel: t.schluessel, stand: staende.get(t.schluessel) }));
}

/** Eintrag für die Semesterwertung einer beendeten Runde. */
export function wertungsEintrag(runde, spiel, rangliste) {
  return {
    rundeId: runde.id, titel: runde.titel, datum: spiel.ende,
    ergebnisse: rangliste.map(r => ({ name: r.name, mitglieder: r.mitglieder, rang: r.rang, punkte: r.punkte, fertig: r.fertig, zeitMs: r.zeitMs, geloest: r.geloest })),
  };
}
