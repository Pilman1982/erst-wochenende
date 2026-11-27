// Einstieg: wählt den Speicher und zeigt je nach Adresse die passende Ansicht.
//   #/                 Startseite (Code eingeben)
//   #/t/123456         Handy eines Teams (?k=<schlüssel> übernimmt ein Team von einem anderen Handy)
//   #/leitung          Leitung: Runden, Klassen, Runde starten, Semesterwertung
//   #/beamer/123456    Beamer und Schiedsrichter (nur Leitung)
import { waehleStore, istDemo } from './store/index.js';
import { h, leere } from './ui.js';
import { T } from './texte.js';

const wurzel = document.getElementById('app');
let abbau = null;
let store = null;

const ctx = {
  get store() { return store; },
  demo: istDemo(),
  geh(ziel) { if (location.hash === ziel) zeige(); else location.hash = ziel; },
  /** Adresse für den QR-Code; mit Schlüssel für die Übernahme durch ein anderes Handy. */
  beitrittsAdresse(code, schluessel) {
    const such = new URLSearchParams(location.search);
    such.delete('k');
    if (schluessel) such.set('k', schluessel);
    const s = such.toString();
    return location.origin + location.pathname + (s ? '?' + s : '') + '#/t/' + code;
  },
};

const ANSICHTEN = {
  start: () => import('./ansicht/start.js'),
  handy: () => import('./ansicht/handy.js'),
  leitung: () => import('./ansicht/leitung.js'),
  beamer: () => import('./ansicht/beamer.js'),
};

function route() {
  const teile = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (teile[0] === 't' && /^\d{6}$/.test(teile[1] || '')) return ['handy', teile[1]];
  if (teile[0] === 'beamer' && /^\d{6}$/.test(teile[1] || '')) return ['beamer', teile[1]];
  if (teile[0] === 'leitung') return ['leitung'];
  return ['start'];
}

let lauf = 0;
async function zeige() {
  const meiner = ++lauf;
  const [name, ...werte] = route();
  try { abbau?.(); } catch (e) { console.error(e); }
  abbau = null;
  document.body.dataset.ansicht = name;
  leere(wurzel).append(h('p', { class: 'laedt' }, T('allg.laedt')));
  try {
    const ansicht = ANSICHTEN[name]();
    ansicht.catch(() => {});
    store ??= await waehleStore();
    const modul = await ansicht;
    if (meiner !== lauf) return;
    leere(wurzel);
    abbau = modul.zeige(wurzel, ctx, ...werte) || null;
  } catch (e) {
    console.error(e);
    if (meiner === lauf) leere(wurzel).append(h('p', { class: 'laedt' }, T('fehler.allgemein')));
  }
}

window.addEventListener('hashchange', zeige);
zeige();
