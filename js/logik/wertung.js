// Rangliste einer Runde und Semesterwertung pro Person.
import { FERTIG_PUNKTE, HALB_PUNKTE, RANG_PUNKTE, TEAM_MAX, TEILNAHME_PUNKTE } from './regeln.js';

const vergleicheText = (a, b) => String(a).localeCompare(String(b), 'de');
const nachBeitritt = (a, b) => a.beigetretenMs - b.beigetretenMs || (a.teamId < b.teamId ? -1 : a.teamId > b.teamId ? 1 : 0);

/** Eine Person zählt nur im zuerst beigetretenen Team. Höchstens TEAM_MAX Personen pro Team. Reihenfolge bleibt. */
export function bereinigeMitglieder(teams) {
  const vergeben = new Set(), ergebnis = new Map();
  for (const t of [...teams].sort(nachBeitritt)) {
    const eigene = [];
    for (const p of t.mitglieder || []) {
      if (eigene.length >= TEAM_MAX || vergeben.has(p) || eigene.includes(p)) continue;
      eigene.push(p);
      vergeben.add(p);
    }
    ergebnis.set(t.teamId, eigene);
  }
  return teams.map(t => ({ ...t, mitglieder: ergebnis.get(t.teamId) }));
}

const standVon = (staende, id) => (staende instanceof Map ? staende.get(id) : staende?.[id]);

/** Rangliste mit Rang und Semesterpunkten. staende: Map oder Objekt teamId → Stand. */
export function rangliste(teams, staende, anzahlEtappen) {
  const zeilen = teams.map(t => {
    const s = standVon(staende, t.teamId) || {};
    return {
      teamId: t.teamId, name: t.name, mitglieder: t.mitglieder || [],
      fertig: !!s.fertig, zeitMs: s.fertig ? s.zeitMs : null,
      geloest: (s.geloestMs || []).length, strafeMs: s.strafeMs || 0,
      letzteLoesungMs: s.letzteLoesungMs ?? null,
    };
  });
  zeilen.sort((a, b) => {
    if (a.fertig !== b.fertig) return a.fertig ? -1 : 1;
    if (a.fertig) return a.zeitMs - b.zeitMs || vergleicheText(a.name, b.name);
    if (a.geloest !== b.geloest) return b.geloest - a.geloest;
    if (a.letzteLoesungMs !== b.letzteLoesungMs) {
      if (a.letzteLoesungMs === null) return 1;
      if (b.letzteLoesungMs === null) return -1;
      return a.letzteLoesungMs - b.letzteLoesungMs;
    }
    return vergleicheText(a.name, b.name);
  });
  return zeilen.map((z, i) => {
    let rang = i + 1;
    if (z.fertig && i > 0 && zeilen[i - 1].fertig && zeilen[i - 1].zeitMs === z.zeitMs) {
      // gleicher Rang wie das Team davor (durch die ganze Kette gleicher Zeiten)
      let j = i; while (j > 0 && zeilen[j - 1].fertig && zeilen[j - 1].zeitMs === z.zeitMs) j--;
      rang = j + 1;
    }
    let punkte;
    if (z.fertig) punkte = rang <= RANG_PUNKTE.length ? RANG_PUNKTE[rang - 1] : FERTIG_PUNKTE;
    else punkte = z.geloest * 2 >= anzahlEtappen && z.geloest > 0 ? HALB_PUNKTE : TEILNAHME_PUNKTE;
    const { letzteLoesungMs, ...rest } = z;
    return { ...rest, rang, punkte };
  });
}

/** Semestertabelle: jede Person der Klassenliste mit ihren Punkten über alle Runden. */
export function semesterTabelle(personen, rundenErgebnisse) {
  const tabelle = new Map(personen.map(p => [p, { name: p, punkte: 0, runden: 0 }]));
  for (const ergebnisse of rundenErgebnisse) {
    for (const e of ergebnisse) {
      for (const p of e.mitglieder || []) {
        const z = tabelle.get(p);
        if (!z) continue;
        z.punkte += e.punkte;
        z.runden++;
      }
    }
  }
  return [...tabelle.values()].sort((a, b) => b.punkte - a.punkte || vergleicheText(a.name, b.name));
}
