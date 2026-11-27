// Sicherheitsregeln: Aufbau am Text geprüft (kein Emulator vorhanden; echte Prüfung in Task 14).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const regeln = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const block = pfad => {
  const i = regeln.indexOf(`match ${pfad} {`);
  assert.ok(i >= 0, pfad);
  let tiefe = 0;
  for (let j = i + `match ${pfad} `.length; j < regeln.length; j++) {
    if (regeln[j] === '{') tiefe++;
    if (regeln[j] === '}' && --tiefe === 0) return regeln.slice(i, j + 1);
  }
  throw new Error('unvollständig: ' + pfad);
};
const erlaubt = text => [...text.matchAll(/allow ([\w, ]+): if ([^;]+);/g)].map(m => ({ was: m[1], wenn: m[2].trim() }));

test('Nur die Leitung erreicht Runden, Klassen, Wertungen und Einstellungen', () => {
  for (const pfad of ['/runden/{id}', '/klassen/{id}', '/wertungen/{klasse}/runden/{code}']) {
    for (const r of erlaubt(block(pfad))) assert.equal(r.wenn, 'istLeitung()', pfad + ' ' + r.was);
  }
  const einst = erlaubt(block('/einstellungen/{id}'));
  assert.ok(einst.every(r => r.wenn === 'istLeitung()' || r.wenn === 'false'));
});

test('Eingaben liest nur die Leitung; Handys schreiben nur bei laufendem Spiel mit Serverzeit', () => {
  const e = block('/eingaben/{id}');
  assert.ok(erlaubt(e).some(r => r.was === 'read' && r.wenn === 'istLeitung()'));
  assert.match(e, /status == 'laeuft'/);
  assert.match(e, /zeit == request\.time/);
  assert.match(e, /ersetzt', false\) == false/);
  assert.match(e, /wert\.size\(\) <= 2000/);
});

test('Inhalt für die Handys erst nach dem Start', () => {
  assert.match(block('/inhalt/{id}'), /status != 'warten'/);
});

test('Teams: auflisten und ändern nur die Leitung', () => {
  const t = erlaubt(block('/teams/{schluessel}'));
  assert.ok(t.some(r => r.was === 'list' && r.wenn === 'istLeitung()'));
  assert.ok(t.some(r => r.was === 'update, delete' && r.wenn === 'istLeitung()'));
});

test('Ein Handy kann beim Beitreten keine Übertrag-Marke setzen', () => {
  const t = block('/teams/{schluessel}');
  const hasOnly = t.match(/hasOnly\(\[([^\]]+)\]\)/)[1];
  assert.ok(!hasOnly.includes('uebertragen'));
});
