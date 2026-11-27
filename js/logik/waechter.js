// Wächter fürs Handy: Steht die Live-Verbindung still (Bildschirm war gesperrt, Netz hat gewechselt),
// sieht das Handy selbst nach. Hier steht nur die Logik; das Nachsehen macht der Speicher, das Takten die Ansicht.

/** So lange wartet das Handy ohne neuen Stand, bis es selbst nachsieht. Jedes Nachsehen kostet zwei Lesezugriffe. */
export const NACHSEHEN_MS = 10_000;

/**
 * Wann das Handy das nächste Mal selbst nachsieht: Millisekunden ab jetzt, oder null = gar nicht.
 * aufgewacht: Bildschirm wurde wieder sichtbar oder das Netz kam zurück.
 */
export function naechsterCheck({ sichtbar, status, wartetAufUrteil, letzteAenderungMs, jetztMs, aufgewacht }) {
  if (aufgewacht) return 0;
  if (!sichtbar) return null;
  if (wartetAufUrteil) return NACHSEHEN_MS;
  if (status !== 'laeuft' && status !== 'warten') return null;
  return Math.max(0, NACHSEHEN_MS - (jetztMs - letzteAenderungMs));
}
