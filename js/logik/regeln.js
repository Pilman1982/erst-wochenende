// Alle Spielregeln an einer Stelle. Nur hier ändern.

/** Strafe für einen falschen Etappen-Code. */
export const FEHLVERSUCH_MS = 60_000;
/** Strafe für einen falschen Wochenend-Code. */
export const FALSCHER_CODE_MS = 120_000;
/** Strafe für Tipp 1 und Tipp 2. */
export const TIPP_MS = [120_000, 240_000];
/** Sperre nach jedem Fehlversuch. Versuche in dieser Zeit zählen nicht. */
export const SPERRE_MS = 15_000;

export const ETAPPEN_MIN = 4;
export const ETAPPEN_MAX = 6;
export const TEAM_MAX = 3;

/** Semesterpunkte: Rang 1–3 im Wochenende, übrige im Wochenende, mindestens die Hälfte gelöst, Teilnahme. */
export const RANG_PUNKTE = [10, 8, 6];
export const FERTIG_PUNKTE = 4;
export const HALB_PUNKTE = 2;
export const TEILNAHME_PUNKTE = 1;

export const FAECHER = ['KUT', 'HYLM'];
export const ARTEN = ['zahl', 'text', 'mehrfach', 'fehlerbild', 'zuordnen', 'reihenfolge'];
