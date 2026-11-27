// Kleine Helfer für die Ansichten. Fremde Texte (Namen, Antworten) gehen immer als Textknoten ins Dokument.
import { T } from './texte.js';

/** Baut ein Element. kinder: Text, Knoten, Listen; null/false wird übersprungen. */
export function h(tag, eigenschaften, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschaften || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  haenge(el, kinder);
  return el;
}

function haenge(el, kinder) {
  for (const kind of kinder) {
    if (kind === null || kind === undefined || kind === false) continue;
    if (Array.isArray(kind)) haenge(el, kind);
    else el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
}

export function leere(el) { el.replaceChildren(); return el; }

/** Nur für SVG-Text aus dem eigenen Code (QR-Code, Zierlinien). */
export function svg(text) {
  const vorlage = document.createElement('template');
  vorlage.innerHTML = text.trim();
  return vorlage.content.firstElementChild;
}

/** Millisekunden als «m:ss». */
export function zeitText(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '–';
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function logo(farbe = 'weiss') {
  return h('img', { class: 'logo', src: new URL(`../bilder/ehl-de-${farbe}.svg`, import.meta.url).href, alt: 'EHL Hotelfachschule Passugg' });
}

/** Die Marke: Titel in Serifenschrift, darunter die Unterzeile. */
export function marke(klein = false) {
  return h('div', { class: 'marke' + (klein ? ' klein' : '') },
    h('h1', null, T('marke.titel')),
    klein ? null : h('p', { class: 'unter' }, T('marke.unter')));
}

/** Rückfrage als Fenster. Ergebnis: true = bestätigt. */
export function rueckfrage(text, jaText) {
  return new Promise(fertig => {
    const d = h('dialog', { class: 'rueckfrage' },
      h('p', null, text),
      h('div', { class: 'knopfzeile' },
        h('button', { class: 'knopf leise', onclick: () => d.close('nein') }, T('allg.abbrechen')),
        h('button', { class: 'knopf', onclick: () => d.close('ja') }, jaText || T('allg.ok'))));
    d.addEventListener('close', () => { d.remove(); fertig(d.returnValue === 'ja'); });
    document.body.append(d);
    d.showModal();
  });
}

/** Fenster mit beliebigem Inhalt und «Schliessen». */
export function fenster(...inhalt) {
  const d = h('dialog', { class: 'rueckfrage breit' }, ...inhalt,
    h('div', { class: 'knopfzeile' }, h('button', { class: 'knopf', onclick: () => d.close() }, T('beamer.schliessen'))));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

/** Kurze Meldung am unteren Rand. */
export function meldung(text) {
  const el = h('div', { class: 'meldung', role: 'status' }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

/** Text zu einem Fehler aus dem Speicher. */
export function fehlerText(e) {
  const schluessel = 'fehler.' + (e && e.code);
  const text = T(schluessel);
  if (text !== schluessel) return text;
  console.error(e);
  return T('fehler.allgemein');
}

/** Fachmarke als Band. */
export const fachBand = fach => h('span', { class: 'fach ' + String(fach || '').toLowerCase() }, T('fach.' + fach));
