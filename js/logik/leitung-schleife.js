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
export function berechneAlles(runde, spiel, teams, eingaben) {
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

/** Nur die Stände, die sich gegenüber dem gespeicherten Stand des Teams geändert haben. */
export function geaenderte(teams, staende) {
  return teams
    .filter(t => staende.has(t.schluessel) && JSON.stringify(t.stand ?? null) !== JSON.stringify(staende.get(t.schluessel)))
    .map(t => ({ schluessel: t.schluessel, stand: staende.get(t.schluessel) }));
}
