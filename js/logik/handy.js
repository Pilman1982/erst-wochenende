// Kleine Entscheidungen der Handy-Ansicht, ohne Browser testbar.

/** Hat das Handy mehr Eingaben geschickt, als der Laptop schon verarbeitet hat? */
export function wartetAufUrteil(gesendet, stand) {
  return gesendet > (stand?.anzahlEingaben ?? 0);
}

/** Was hat sich zwischen zwei Ständen getan? Für die Rückmeldung nach einem Versuch. */
export function rueckmeldung(alt, neu) {
  if (!alt || !neu) return null;
  if (neu.aktuell > alt.aktuell) return { art: 'richtig', stueck: neu.stuecke[neu.stuecke.length - 1] };
  const codeIndex = neu.fehlversuche.length - 1;
  for (let i = 0; i < neu.fehlversuche.length; i++) {
    if ((neu.fehlversuche[i] ?? 0) > (alt.fehlversuche?.[i] ?? 0)) return { art: i === codeIndex ? 'falscherCode' : 'falsch' };
  }
  return null;
}

/** So lange wartet das Handy auf ein Urteil, bevor es annimmt, dass eine Eingabe verloren ging. */
export const URTEIL_GEDULD_MS = 45_000;

/**
 * Ging eine Eingabe verloren (Seite neu geladen, bevor sie beim Server war), bliebe «gesendet» für immer zu hoch.
 * Nach URTEIL_GEDULD_MS ohne Urteil gilt der Stand vom Server.
 */
export function heileGesendet(gesendet, stand, seitSendenMs) {
  const verarbeitet = stand?.anzahlEingaben ?? 0;
  if (gesendet > verarbeitet && seitSendenMs < URTEIL_GEDULD_MS) return gesendet;
  return Math.min(gesendet, verarbeitet);
}
