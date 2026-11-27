// Lesefassung einer Runde: alle Etappen mit Lösung, Tipps und Erklärung als eigenständige, druckbare Seite.
//   node werkzeug/lesefassung.mjs <runde.json> [ausgabe.html]
// Ohne Ausgabepfad entsteht <runde>-Lesefassung.html neben der Datei.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pruefeRunde } from '../js/logik/runde.js';

const FARBE = { KUT: '#B6633F', HYLM: '#005779' };
const FACH = { KUT: 'Küchentheorie', HYLM: 'Hygiene' };
const ART = { zahl: 'Zahl', text: 'Wort', mehrfach: 'Mehrfachauswahl', fehlerbild: 'Fehlerbild', zuordnen: 'Zuordnen', reihenfolge: 'Reihenfolge' };

const m = t => String(t ?? '').replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[z]));
const liste = (eintraege, geordnet = false) => `<${geordnet ? 'ol' : 'ul'}>${eintraege.map(x => `<li>${x}</li>`).join('')}</${geordnet ? 'ol' : 'ul'}>`;

function datenHtml(e) {
  const d = e.daten || {};
  switch (e.art) {
    case 'zahl': return d.einheit ? `<p>Einheit: ${m(d.einheit)}</p>` : '';
    case 'mehrfach': return liste(d.optionen.map(m));
    case 'fehlerbild': return liste(d.zeilen.map(m), true);
    case 'zuordnen': return `<p>Begriffe: ${d.begriffe.map(m).join(', ')}<br>Gruppen: ${d.gruppen.map(m).join(', ')}</p>`;
    default: return '';
  }
}

function loesungHtml(e) {
  const d = e.daten || {}, l = e.loesung;
  switch (e.art) {
    case 'zahl': return `${l.werte.map(m).join(' oder ')}${d.einheit ? ' ' + m(d.einheit) : ''}${l.toleranz ? ` (± ${m(l.toleranz)})` : ''}`;
    case 'text': return l.werte.map(m).join(' oder ');
    case 'mehrfach': return liste(l.map(i => m(d.optionen[i])));
    case 'fehlerbild': return liste([...l].sort((a, b) => a - b).map(i => `Zeile ${i + 1}: ${m(d.zeilen[i])}`));
    case 'zuordnen': return liste(d.begriffe.map((b, i) => `${m(b)} → ${m(d.gruppen[l[i]])}`));
    case 'reihenfolge': return liste(d.elemente.map(m), true);
    default: return '';
  }
}

export function erzeugeLesefassung(runde) {
  const { fehler, hinweise } = pruefeRunde(runde);
  const wochen = Object.entries(runde.wochen || {}).map(([f, w]) => `${m(f)} SW ${m(w)}`).join(' · ');
  const etappen = (runde.etappen || []).map((e, i) => `
  <section class="etappe" style="--fach:${FARBE[e.fach] || '#001436'}">
    <h2>Etappe ${i + 1}: ${m(e.titel)}</h2>
    <p class="marke">${m(FACH[e.fach] || e.fach)} · ${m(ART[e.art] || e.art)} · Stück <b>${m(e.stueck)}</b></p>
    <p><b>Auftrag:</b> ${m(e.auftrag)}</p>
    ${datenHtml(e)}
    ${e.beamer ? `<div class="beamer"><b>Nur auf dem Beamer: ${m(e.beamer.titel)}</b>${liste(e.beamer.zeilen.map(m))}</div>` : ''}
    <div class="loesung"><b>Lösung:</b> ${loesungHtml(e)}</div>
    <p><b>Tipp 1:</b> ${m(e.tipps?.[0])}<br><b>Tipp 2:</b> ${m(e.tipps?.[1])}</p>
    <p><b>Erklärung (Auflösung):</b> ${m(e.erklaerung)}</p>
    <p class="leise">Lernziel: ${m(e.lernziel)} · Bezug: ${m(e.bezug)}</p>
  </section>`).join('');
  const s = runde.schluss || {};
  return `<!doctype html>
<html lang="de-CH"><head><meta charset="utf-8"><title>Lesefassung ${m(runde.id)}</title>
<style>
  body { font-family: "Segoe UI", system-ui, sans-serif; color: #001436; max-width: 820px; margin: 24px auto; padding: 0 20px; line-height: 1.45; }
  h1 { font-family: Georgia, serif; font-weight: 500; margin-bottom: 4px; }
  .kopf { border-bottom: 3px solid #001436; padding-bottom: 10px; margin-bottom: 18px; }
  .meldungen { background: #fbeaea; border-left: 4px solid #7A2E3A; padding: 8px 14px; }
  .hinweise { background: #f6f3ee; border-left: 4px solid #A8842C; padding: 8px 14px; }
  .etappe { border-left: 6px solid var(--fach); padding: 4px 16px; margin: 18px 0; break-inside: avoid; }
  .etappe h2 { font-size: 18px; margin: 8px 0 2px; }
  .marke { color: var(--fach); font-size: 13px; text-transform: uppercase; letter-spacing: .08em; margin: 0 0 8px; }
  .beamer { background: #eef3f6; padding: 6px 12px; margin: 8px 0; }
  .loesung { background: #eaf4ec; padding: 6px 12px; margin: 8px 0; }
  .leise { color: #6c7385; font-size: 13px; }
  @media print { body { margin: 0; } }
</style></head><body>
<div class="kopf">
  <h1>${m(runde.titel)}</h1>
  <p>${m(runde.id)} · ${wochen}${runde.einFach ? ` · nur ein Fach: ${m(runde.einFach)}` : ''}</p>
</div>
${fehler.length ? `<div class="meldungen"><b>Fehler</b>${liste(fehler.map(m))}</div>` : ''}
${hinweise.length ? `<div class="hinweise"><b>Hinweise</b>${liste(hinweise.map(m))}</div>` : ''}
<p><b>Szene:</b> ${m(runde.szene)}</p>
${etappen}
<section class="etappe" style="--fach:#001436">
  <h2>Schluss: Wochenend-Code</h2>
  <p><b>Hinweis${s.beamer ? ' (nur auf dem Beamer)' : ''}:</b> ${m(s.hinweis)}</p>
  <div class="loesung"><b>Code:</b> ${(s.codes || []).map(m).join(' oder ')}</div>
</section>
</body></html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const datei = process.argv[2];
  if (!datei) { console.error('Aufruf: node werkzeug/lesefassung.mjs <runde.json> [ausgabe.html]'); process.exit(2); }
  const ziel = process.argv[3] || datei.replace(/\.json$/i, '') + '-Lesefassung.html';
  writeFileSync(ziel, erzeugeLesefassung(JSON.parse(readFileSync(datei, 'utf8'))));
  console.log('Lesefassung: ' + ziel);
}
