// Eingaben am Handy, eine pro Etappenart. Alles mit Tippen bedienbar.
// Jede Eingabe liest und schreibt ihren Zustand im «entwurf», damit ein Neuzeichnen nichts verliert.
import { h } from '../ui.js';
import { T } from '../texte.js';

/**
 * @returns {{ el: Node, wert: () => any|null }}  wert() ist null, solange die Eingabe unvollständig ist.
 */
export function eingabeFuer(etappe, entwurf, geaendert = () => {}) {
  const d = etappe.daten || {};
  switch (etappe.art) {
    case 'zahl': return feldEingabe(entwurf, geaendert, { inputmode: 'decimal', klasse: 'feld zahl', label: T('handy.zahlFeld'), einheit: d.einheit });
    case 'text': return feldEingabe(entwurf, geaendert, { inputmode: 'text', klasse: 'feld', label: T('handy.textFeld') });
    case 'mehrfach': return auswahlEingabe(d.optionen, entwurf, geaendert, T('handy.mehrfachHilfe'), false);
    case 'fehlerbild': return auswahlEingabe(d.zeilen, entwurf, geaendert, T('handy.fehlerbildHilfe'), true);
    case 'zuordnen': return zuordnenEingabe(d.begriffe, d.gruppen, entwurf, geaendert);
    case 'reihenfolge': return reihenfolgeEingabe(d.elemente, entwurf, geaendert);
    default: return { el: h('p', { class: 'fehler' }, etappe.art), wert: () => null };
  }
}

function feldEingabe(entwurf, geaendert, { inputmode, klasse, label, einheit }) {
  const feld = h('input', {
    class: klasse, inputmode, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label, placeholder: label,
    value: entwurf.text || '',
    oninput: () => { entwurf.text = feld.value; geaendert(); },
  });
  return {
    el: einheit ? h('div', { class: 'zahlzeile' }, feld, h('span', { class: 'einheit' }, einheit)) : feld,
    wert: () => (String(entwurf.text || '').trim() ? entwurf.text.trim() : null),
    feld,
  };
}

function auswahlEingabe(eintraege, entwurf, geaendert, hilfe, nummeriert) {
  entwurf.auswahl ??= [];
  const liste = h('ul', { class: 'zeilen' });
  eintraege.forEach((text, i) => {
    const knopf = h('button', {
      type: 'button', class: 'zeile' + (entwurf.auswahl.includes(i) ? ' an' : ''), 'aria-pressed': String(entwurf.auswahl.includes(i)),
      onclick: () => {
        const an = !entwurf.auswahl.includes(i);
        entwurf.auswahl = an ? [...entwurf.auswahl, i] : entwurf.auswahl.filter(x => x !== i);
        knopf.classList.toggle('an', an);
        knopf.setAttribute('aria-pressed', String(an));
        geaendert();
      },
    }, h('i', null, nummeriert ? i + 1 : '✓'), h('span', null, text));
    liste.append(h('li', null, knopf));
  });
  return {
    el: h('div', null, h('p', { class: 'hilfe' }, hilfe), liste),
    wert: () => (entwurf.auswahl.length ? [...entwurf.auswahl].sort((a, b) => a - b) : null),
  };
}

function zuordnenEingabe(begriffe, gruppen, entwurf, geaendert) {
  entwurf.zuordnung ??= begriffe.map(() => null);
  entwurf.gewaehlt ??= 0;
  const liste = h('ul', { class: 'zeilen' });
  const gruppenKnoepfe = h('div', { class: 'gruppen' });
  const zeichne = () => {
    liste.replaceChildren(...begriffe.map((b, i) => h('li', null, h('button', {
      type: 'button', class: 'zeile' + (entwurf.gewaehlt === i ? ' gewaehlt' : ''),
      onclick: () => { entwurf.gewaehlt = i; zeichne(); },
    }, h('span', null, b), h('span', { class: 'gruppe' + (entwurf.zuordnung[i] !== null ? ' gesetzt' : '') },
      entwurf.zuordnung[i] !== null ? gruppen[entwurf.zuordnung[i]] : T('handy.ohneGruppe'))))));
    gruppenKnoepfe.replaceChildren(...gruppen.map((g, gi) => h('button', {
      type: 'button', class: 'knopf navy klein',
      onclick: () => {
        if (entwurf.gewaehlt === null) return;
        entwurf.zuordnung[entwurf.gewaehlt] = gi;
        const naechster = entwurf.zuordnung.findIndex((z, k) => z === null && k !== entwurf.gewaehlt);
        entwurf.gewaehlt = naechster >= 0 ? naechster : entwurf.gewaehlt;
        zeichne(); geaendert();
      },
    }, g)));
  };
  zeichne();
  return {
    el: h('div', null, h('p', { class: 'hilfe' }, T('handy.zuordnenHilfe')), liste, gruppenKnoepfe),
    wert: () => (entwurf.zuordnung.every(z => z !== null) ? [...entwurf.zuordnung] : null),
  };
}

function reihenfolgeEingabe(elemente, entwurf, geaendert) {
  entwurf.reihenfolge ??= [...elemente];
  const liste = h('ul', { class: 'zeilen' });
  const tausche = (i, j) => {
    const r = entwurf.reihenfolge;
    if (j < 0 || j >= r.length) return;
    [r[i], r[j]] = [r[j], r[i]];
    zeichne(); geaendert();
  };
  const zeichne = () => liste.replaceChildren(...entwurf.reihenfolge.map((text, i) => h('li', { class: 'reihe' },
    h('div', { class: 'zeile' }, h('i', null, i + 1), h('span', null, text)),
    h('button', { type: 'button', class: 'pfeil', 'aria-label': T('handy.hoch'), disabled: i === 0, onclick: () => tausche(i, i - 1) }, '↑'),
    h('button', { type: 'button', class: 'pfeil', 'aria-label': T('handy.runter'), disabled: i === entwurf.reihenfolge.length - 1, onclick: () => tausche(i, i + 1) }, '↓'))));
  zeichne();
  return { el: liste, wert: () => [...entwurf.reihenfolge] };
}
