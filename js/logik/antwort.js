// Prüft eine Eingabe gegen die Lösung einer Etappe. Grosszügig beim Lesen, streng beim Ergebnis. Wirft nie.

const ERSATZ = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss' };

/** Kleinschreibung, Umlaute ausgeschrieben, Akzente weg, nur Buchstaben a–z und Ziffern. */
export function normalisiere(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, z => ERSATZ[z])
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '');
}

/** Erste Zahl im Text, mit Komma oder Punkt, ohne Tausender-Apostroph. Sonst null. */
export function leseZahl(text) {
  const t = String(text ?? '').replace(/['’\s]/g, '').replace(/,/g, '.');
  const m = t.match(/[-−]?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace('−', '-'));
  return Number.isFinite(n) ? n : null;
}

const istIndexListe = w => Array.isArray(w) && w.every(i => Number.isInteger(i));
const gleicheMenge = (a, b) => {
  const x = new Set(a), y = new Set(b);
  return x.size === y.size && [...x].every(i => y.has(i));
};
const gleicheListe = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function pruefeAntwort(etappe, wert) {
  try {
    const l = etappe?.loesung;
    switch (etappe?.art) {
      case 'zahl': {
        const n = leseZahl(wert);
        return n !== null && l.werte.some(w => Math.abs(n - w) <= (l.toleranz || 0) + 1e-9);
      }
      case 'text': {
        const n = normalisiere(wert);
        return n !== '' && l.werte.some(w => normalisiere(w) === n);
      }
      case 'mehrfach':
      case 'fehlerbild':
        return istIndexListe(wert) && gleicheMenge(wert, l);
      case 'zuordnen':
        return istIndexListe(wert) && gleicheListe(wert, l);
      case 'reihenfolge':
        return Array.isArray(wert) && gleicheListe(wert.map(String), etappe.daten.elemente);
      default:
        return false;
    }
  } catch {
    return false;
  }
}
