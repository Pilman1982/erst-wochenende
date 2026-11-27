// Eine Runde prüfen (vor dem Hochladen) und den öffentlichen Teil für die Handys bilden.
// Format: siehe Bauplan, Abschnitt «Datenformat einer Runde».
import { ARTEN, ETAPPEN_MAX, ETAPPEN_MIN, FAECHER } from './regeln.js';
import { normalisiere, pruefeAntwort } from './antwort.js';

const ID_MUSTER = /^(HS|FS)\d{2}_SW\d{1,2}[a-z]?$/;
const ETAPPE_PFLICHT = ['titel', 'fach', 'art', 'auftrag', 'daten', 'tipps', 'stueck', 'erklaerung', 'lernziel', 'bezug'];
const leer = v => v === undefined || v === null || (typeof v === 'string' && !v.trim());
const indizesIn = (liste, n) => Array.isArray(liste) && liste.length > 0 && liste.every(i => Number.isInteger(i) && i >= 0 && i < n);

/** Die richtige Eingabe für eine Etappe, so wie ein Handy sie schicken würde. */
export function richtigeEingabe(e) {
  switch (e.art) {
    case 'zahl': return String(e.loesung.werte[0]);
    case 'text': return String(e.loesung.werte[0]);
    case 'reihenfolge': return [...e.daten.elemente];
    default: return e.loesung;
  }
}

function loesungGueltig(e) {
  const d = e.daten || {}, l = e.loesung;
  switch (e.art) {
    case 'zahl': return l && Array.isArray(l.werte) && l.werte.length > 0 && l.werte.every(Number.isFinite)
      && Number.isFinite(l.toleranz ?? 0) && (l.toleranz ?? 0) >= 0;
    case 'text': return l && Array.isArray(l.werte) && l.werte.length > 0 && l.werte.every(w => normalisiere(w) !== '');
    case 'mehrfach': return Array.isArray(d.optionen) && indizesIn(l, d.optionen.length);
    case 'fehlerbild': return Array.isArray(d.zeilen) && indizesIn(l, d.zeilen.length);
    case 'zuordnen': return Array.isArray(d.begriffe) && Array.isArray(d.gruppen) && Array.isArray(l)
      && l.length === d.begriffe.length && l.every(i => Number.isInteger(i) && i >= 0 && i < d.gruppen.length);
    case 'reihenfolge': return Array.isArray(d.elemente) && d.elemente.length >= 2
      && new Set(d.elemente).size === d.elemente.length;
    default: return false;
  }
}

const buchstaben = t => [...normalisiere(t)].sort().join('');

export function pruefeRunde(runde) {
  const fehler = [], hinweise = [];
  const r = runde || {};
  if (leer(r.id) || !ID_MUSTER.test(r.id)) fehler.push('id fehlt oder passt nicht zum Muster «FS27_SW13».');
  for (const f of ['titel', 'szene']) if (leer(r[f])) fehler.push(`${f} fehlt.`);
  const etappen = Array.isArray(r.etappen) ? r.etappen : [];
  if (etappen.length < ETAPPEN_MIN || etappen.length > ETAPPEN_MAX) {
    fehler.push(`Etappen: ${etappen.length} statt ${ETAPPEN_MIN} bis ${ETAPPEN_MAX}.`);
  }
  etappen.forEach((e, i) => {
    const n = `Etappe ${i + 1}`;
    for (const f of ETAPPE_PFLICHT) if (leer(e[f])) fehler.push(`${n}: ${f} fehlt.`);
    if (!leer(e.fach) && !FAECHER.includes(e.fach)) fehler.push(`${n}: Fach «${e.fach}» unbekannt (KUT oder HYLM).`);
    if (!ARTEN.includes(e.art)) { fehler.push(`${n}: Art «${e.art}» unbekannt.`); return; }
    if (!Array.isArray(e.tipps) || e.tipps.length !== 2 || e.tipps.some(leer)) fehler.push(`${n}: Tipps: genau 2 nötig.`);
    if (!loesungGueltig(e)) fehler.push(`${n}: Lösung ungültig.`);
    else if (!pruefeAntwort(e, richtigeEingabe(e))) fehler.push(`${n}: Lösung besteht die eigene Prüfung nicht.`);
    if (e.beamer && (leer(e.beamer.titel) || !Array.isArray(e.beamer.zeilen) || !e.beamer.zeilen.length)) {
      fehler.push(`${n}: Beamer braucht titel und zeilen.`);
    }
  });
  const s = r.schluss || {};
  const codes = Array.isArray(s.codes) ? s.codes.filter(c => normalisiere(c)) : [];
  if (!codes.length) fehler.push('Code: schluss.codes fehlt.');
  else if (etappen.length && buchstaben(codes[0]) !== buchstaben(etappen.map(e => e.stueck ?? '').join(''))) {
    fehler.push(`Code «${codes[0]}» lässt sich nicht aus den Stücken bilden.`);
  }
  if (codes.length && etappen.length && normalisiere(etappen.map(e => e.stueck ?? '').join('')) === normalisiere(codes[0])) {
    hinweise.push('Die Stücke ergeben den Code schon in der Reihenfolge der Etappen. Für mehr Knobeln die Stücke anders verteilen.');
  }
  if (leer(s.hinweis)) fehler.push('schluss.hinweis fehlt.');
  if (!etappen.some(e => e.beamer) && s.beamer !== true) fehler.push('Beamer: Mindestens eine Angabe muss nur auf dem Beamer stehen.');
  const faecher = new Set(etappen.map(e => e.fach));
  if (leer(r.einFach)) {
    if (!FAECHER.every(f => faecher.has(f))) fehler.push('Fach: Beide Fächer (KUT und HYLM) müssen vorkommen, sonst einFach mit Begründung setzen.');
  } else {
    hinweise.push(`einFach gesetzt: ${r.einFach}`);
  }
  return { fehler, hinweise };
}

// ---------- Öffentlicher Teil ----------

function zufallAus(text) {
  let h = 2166136261;
  for (const z of text) h = Math.imul(h ^ z.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gemischt(liste, startwert) {
  const z = zufallAus(startwert), a = [...liste];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.every((v, i) => v === liste[i])) a.push(a.shift());
  return a;
}

/**
 * Was die Handys sehen dürfen: ohne Lösungen, Tipps, Stücke, Erklärungen und ohne Beamer-Inhalte.
 * geheim: zufälliger Text pro Spiel, damit sich die Mischung einer Reihenfolge nicht aus dem Code nachrechnen lässt.
 */
export function oeffentlicherTeil(runde, geheim = '') {
  return {
    id: runde.id,
    titel: runde.titel,
    szene: runde.szene,
    etappen: runde.etappen.map((e, i) => ({
      titel: e.titel,
      fach: e.fach,
      art: e.art,
      auftrag: e.auftrag,
      daten: e.art === 'reihenfolge' ? { elemente: gemischt(e.daten.elemente, `${geheim}#${runde.id}#${i}`) } : structuredClone(e.daten),
      beamer: e.beamer ? { titel: e.beamer.titel } : null,
      tippAnzahl: e.tipps.length,
    })),
    schluss: { hinweis: runde.schluss.beamer ? null : runde.schluss.hinweis, beamer: !!runde.schluss.beamer },
  };
}
