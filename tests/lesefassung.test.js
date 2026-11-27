// Lesefassung: alle Etappen mit Lösung, damit Michael nicht durchspielen muss.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erzeugeLesefassung } from '../werkzeug/lesefassung.mjs';

const runde = JSON.parse(readFileSync(new URL('../beispiel/demo-runde.json', import.meta.url), 'utf8'));
const html = erzeugeLesefassung(runde);

test('enthält Titel, jede Etappe, jede Erklärung und den Code', () => {
  assert.ok(html.includes(runde.titel));
  for (const e of runde.etappen) {
    assert.ok(html.includes(e.titel), e.titel);
    assert.ok(html.includes(e.erklaerung), e.erklaerung);
    for (const t of e.tipps) assert.ok(html.includes(t), t);
  }
  assert.ok(html.includes(runde.schluss.codes[0]));
});

test('Lösungen lesbar: Zeilennummern 1-basiert und Gruppen mit Namen', () => {
  assert.match(html, /Zeile 2[^<]*Milch 3 l/);
  assert.match(html, /Karotte\s*→\s*Gemüse/);
  assert.ok(html.includes('Milch 5 l'), 'Beamer-Inhalt sichtbar');
});

test('Fehler der Runde stehen oben', () => {
  const kaputt = structuredClone(runde);
  kaputt.schluss.codes = ['FALSCH'];
  assert.match(erzeugeLesefassung(kaputt), /lässt sich nicht aus den Stücken bilden/);
});

test('Text wird maskiert', () => {
  const r = structuredClone(runde);
  r.titel = 'Demo <b>fett</b> & Co';
  assert.ok(erzeugeLesefassung(r).includes('Demo &lt;b&gt;fett&lt;/b&gt; &amp; Co'));
});
