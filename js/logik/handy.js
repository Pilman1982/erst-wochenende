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
