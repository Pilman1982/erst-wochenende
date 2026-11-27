// Klassenliste aus einem Textfeld: eine Person pro Zeile.
import { fehler } from '../store/gemeinsam.js';
import { normalisiere } from './antwort.js';

export function leseKlassenliste(text) {
  const namen = String(text ?? '').split(/\r?\n/).map(z => z.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const gesehen = new Set();
  for (const n of namen) {
    const k = normalisiere(n);
    if (gesehen.has(k)) { const e = fehler('doppelt'); e.wert = n; throw e; }
    gesehen.add(k);
  }
  return namen;
}
