// Texte: alle benutzten Schlüssel vorhanden, Schweizer Rechtschreibung, Sie-Form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXTE, T } from '../js/texte.js';

const quellen = ['js/main.js', ...readdirSync(new URL('../js/ansicht/', import.meta.url)).map(n => 'js/ansicht/' + n)]
  .map(p => readFileSync(new URL('../' + p, import.meta.url), 'utf8'));

test('Jeder benutzte Text-Schlüssel steht in texte.js', () => {
  const benutzt = new Set(quellen.flatMap(q => [...q.matchAll(/\bT\('([\w.]+)'/g)].map(m => m[1])));
  assert.ok(benutzt.size > 5, 'Ansichten benutzen T()');
  for (const s of benutzt) assert.ok(s in TEXTE, s);
});

test('Kein ß und keine Du-Form', () => {
  for (const [k, v] of Object.entries(TEXTE)) {
    assert.ok(!v.includes('ß'), k);
    assert.ok(!/\b(du|dich|dir|dein|deine|euch|euer|eure)\b/i.test(v), k + ': ' + v);
  }
});

test('Platzhalter werden ersetzt, unbekannte Schlüssel zeigen sich selbst', () => {
  assert.equal(T('handy.tippKnopf', { stufe: 1, minuten: 2 }), 'Tipp 1 (+2 Min.)');
  assert.equal(T('gibtsnicht'), 'gibtsnicht');
});
