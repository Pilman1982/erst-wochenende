// Leitung: anmelden, Runde starten, Runden hochladen, Klassen pflegen, Semesterwertung.
import { h, leere, marke, meldung, rueckfrage, fehlerText } from '../ui.js';
import { T } from '../texte.js';
import { pruefeRunde } from '../logik/runde.js';
import { leseKlassenliste } from '../logik/klassenliste.js';
import { semesterTabelle } from '../logik/wertung.js';

const REITER = ['spiel', 'runden', 'klassen', 'wertung'];
const REITER_TEXT = { spiel: 'leitung.tabSpiel', runden: 'leitung.tabRunden', klassen: 'leitung.tabKlassen', wertung: 'leitung.tabWertung' };

export function zeige(wurzel, ctx) {
  const { store } = ctx;
  let reiter = sessionStorage.getItem('ew-reiter') || 'spiel';
  const seite = h('div', { class: 'leitung' });
  wurzel.append(seite);

  const abmelden = store.leitung.beobachten(konto => {
    leere(seite);
    if (!konto) { seite.append(anmeldeFormular()); return; }
    seite.append(
      h('header', { class: 'l-kopf' }, marke(true),
        h('div', null, h('span', { style: 'margin-right:14px;font-size:14px;opacity:.8' }, konto.email),
          h('button', { class: 'knopf leise klein', onclick: () => store.leitung.abmelden() }, T('leitung.abmelden')))),
      inhalt());
  });

  function anmeldeFormular() {
    const email = h('input', { class: 'feld', type: 'email', autocomplete: 'username' });
    const pw = h('input', { class: 'feld', type: 'password', autocomplete: 'current-password' });
    const fehler = h('p', { class: 'fehler', role: 'alert' });
    return h('div', { class: 'l-in' }, h('form', {
      class: 'formular anmelden',
      onsubmit: async e => {
        e.preventDefault();
        fehler.textContent = '';
        try { await store.leitung.anmelden(email.value, pw.value); } catch (err) { fehler.textContent = fehlerText(err); }
      },
    }, h('h2', null, T('leitung.titel')),
    h('label', null, h('span', { class: 'lab' }, T('leitung.email')), email),
    h('label', null, h('span', { class: 'lab' }, T('leitung.passwort')), pw),
    h('button', { class: 'knopf gross' }, T('leitung.anmelden')), fehler,
    ctx.demo ? h('p', { class: 'demohinweis' }, T('allg.demo')) : null));
  }

  function inhalt() {
    const bereich = h('div');
    const leiste = h('nav', { class: 'reiter' }, REITER.map(r => h('button', {
      class: r === reiter ? 'an' : null,
      onclick: () => { reiter = r; sessionStorage.setItem('ew-reiter', r); leere(seite.lastChild).append(...inhalt().childNodes); },
    }, T(REITER_TEXT[r]))));
    const fuellen = { spiel: spielReiter, runden: rundenReiter, klassen: klassenReiter, wertung: wertungReiter }[reiter];
    fuellen(bereich).catch(e => bereich.append(h('p', { class: 'fehler' }, fehlerText(e))));
    return h('main', { class: 'l-in' }, leiste, bereich);
  }

  // ----- Runde starten -----
  async function spielReiter(bereich) {
    const [runden, klassen] = await Promise.all([store.runden.liste(), store.klassen.liste()]);
    if (!runden.length) { bereich.append(h('p', null, T('leitung.keineRunden'))); return; }
    if (!klassen.length) { bereich.append(h('p', null, T('leitung.keineKlassen'))); return; }
    const rundeWahl = h('select', { class: 'feld' }, runden.map(r => h('option', { value: r.id }, `${r.id} · ${r.titel}`)));
    rundeWahl.value = runden[runden.length - 1].id;
    const klasseWahl = h('select', { class: 'feld' }, klassen.map(k => h('option', { value: k.id }, k.name)));
    const fehler = h('p', { class: 'fehler', role: 'alert' });
    const knopf = h('button', {
      class: 'knopf gross',
      onclick: async () => {
        knopf.disabled = true;
        try {
          const runde = await store.runden.lade(rundeWahl.value);
          const klasse = klassen.find(k => k.id === klasseWahl.value);
          const code = await store.spiel.anlegen({ runde, klasse });
          ctx.geh('#/beamer/' + code);
        } catch (e) { fehler.textContent = fehlerText(e); knopf.disabled = false; }
      },
    }, T('leitung.spielAnlegen'));
    bereich.append(h('div', { class: 'formular' },
      h('label', null, h('span', { class: 'lab' }, T('leitung.runde')), rundeWahl),
      h('label', null, h('span', { class: 'lab' }, T('leitung.klasse')), klasseWahl),
      knopf, fehler));
  }

  // ----- Runden -----
  async function rundenReiter(bereich) {
    const liste = h('ul', { class: 'liste' });
    const zeigeListe = async () => {
      leere(liste).append(...(await store.runden.liste()).map(r => h('li', null, h('span', null, h('b', null, r.id), ' · ', r.titel), h('small', null, r.semester))));
    };
    const pruefung = h('div');
    let geprueft = null;
    const speichern = h('button', {
      class: 'knopf', disabled: true,
      onclick: async () => {
        try { await store.runden.speichere(geprueft); meldung(T('leitung.gespeichert')); leere(pruefung); speichern.disabled = true; await zeigeListe(); }
        catch (e) { meldung(fehlerText(e)); }
      },
    }, T('leitung.speichern'));
    const pruefen = runde => {
      leere(pruefung);
      geprueft = null; speichern.disabled = true;
      const { fehler, hinweise } = pruefeRunde(runde);
      pruefung.append(h('p', null, h('b', null, runde.id || '?'), ' · ', runde.titel || ''));
      if (fehler.length) pruefung.append(h('div', { class: 'meldungen' }, h('b', null, T('leitung.fehlerListe')), h('ul', null, fehler.map(f => h('li', null, f)))));
      if (hinweise.length) pruefung.append(h('div', { class: 'hinweise' }, h('b', null, T('leitung.hinweisListe')), h('ul', null, hinweise.map(f => h('li', null, f)))));
      if (!fehler.length) { geprueft = runde; speichern.disabled = false; }
    };
    const datei = h('input', {
      type: 'file', accept: '.json,application/json',
      onchange: async () => {
        const f = datei.files[0];
        if (!f) return;
        try { pruefen(JSON.parse(await f.text())); }
        catch { leere(pruefung).append(h('p', { class: 'fehler' }, T('leitung.unlesbar'))); }
      },
    });
    const demo = h('button', {
      class: 'knopf leise klein',
      onclick: async () => pruefen(await (await fetch(new URL('../../beispiel/demo-runde.json', import.meta.url))).json()),
    }, T('leitung.demoRunde'));
    bereich.append(h('div', { class: 'formular' },
      h('label', null, h('span', { class: 'lab' }, T('leitung.datei')), datei),
      h('p', { class: 'hilfe' }, T('leitung.dateiHilfe')),
      pruefung, h('div', { class: 'knopfzeile', style: 'justify-content:flex-start' }, speichern, demo)), liste);
    await zeigeListe();
  }

  // ----- Klassen -----
  async function klassenReiter(bereich) {
    const klassen = await store.klassen.liste();
    const name = h('input', { class: 'feld' });
    const personen = h('textarea', { class: 'feld' });
    const fehler = h('p', { class: 'fehler', role: 'alert' });
    let id = null;
    const wahl = h('select', {
      class: 'feld',
      onchange: () => {
        const k = klassen.find(x => x.id === wahl.value);
        id = k?.id ?? null; name.value = k?.name ?? ''; personen.value = (k?.personen ?? []).join('\n');
      },
    }, h('option', { value: '' }, T('leitung.klasseNeu')), klassen.map(k => h('option', { value: k.id }, `${k.name} (${T('leitung.personenZahl', { n: k.personen.length })})`)));
    const speichern = h('button', {
      class: 'knopf',
      onclick: async () => {
        fehler.textContent = '';
        try {
          const liste = leseKlassenliste(personen.value);
          if (!name.value.trim()) { name.focus(); return; }
          id = await store.klassen.speichere({ id, name: name.value, personen: liste });
          meldung(T('leitung.gespeichert'));
          leere(bereich); await klassenReiter(bereich);
        } catch (e) { fehler.textContent = e.code === 'doppelt' ? T('fehler.doppelt', { name: e.wert }) : fehlerText(e); }
      },
    }, T('leitung.speichern'));
    bereich.append(h('div', { class: 'formular' }, wahl,
      h('label', null, h('span', { class: 'lab' }, T('leitung.klasseName')), name),
      h('label', null, h('span', { class: 'lab' }, T('leitung.personen')), personen),
      h('div', { class: 'knopfzeile', style: 'justify-content:flex-start' }, speichern), fehler));
  }

  // ----- Semesterwertung -----
  async function wertungReiter(bereich) {
    const klassen = await store.klassen.liste();
    if (!klassen.length) { bereich.append(h('p', null, T('leitung.keineKlassen'))); return; }
    const tabelle = h('div');
    const wahl = h('select', { class: 'feld', onchange: () => fuelle() }, klassen.map(k => h('option', { value: k.id }, k.name)));
    const zurueck = h('button', {
      class: 'knopf leise klein',
      onclick: async () => {
        if (!(await rueckfrage(T('leitung.zuruecksetzenFrage'), T('leitung.zuruecksetzenJa')))) return;
        await store.wertung.zuruecksetzen(wahl.value);
        await fuelle();
      },
    }, T('leitung.zuruecksetzen'));
    async function fuelle() {
      const k = klassen.find(x => x.id === wahl.value);
      const runden = await store.wertung.liste(k.id);
      leere(tabelle).append(semesterTabelleHtml(k.personen, runden));
    }
    bereich.append(h('div', { class: 'formular' }, wahl), h('div', { style: 'margin:18px 0' }, tabelle), zurueck);
    await fuelle();
  }

  return () => abmelden();
}

/** Tabelle der Semesterwertung (auch für den Beamer). */
export function semesterTabelleHtml(personen, runden) {
  if (!runden.length) return h('p', null, T('leitung.keineWertung'));
  const zeilen = semesterTabelle(personen, runden.map(r => r.ergebnisse || []));
  let rang = 0, vorher = null;
  return h('div', null,
    h('p', { class: 'hilfe' }, T('leitung.rundenGespielt', { n: runden.length })),
    h('table', { class: 'tabelle' },
      h('thead', null, h('tr', null, h('th', null, T('tabelle.rang')), h('th', null, T('tabelle.name')), h('th', { class: 'zahl' }, T('tabelle.runden')), h('th', { class: 'zahl' }, T('tabelle.punkte')))),
      h('tbody', null, zeilen.map((z, i) => {
        if (z.punkte !== vorher) { rang = i + 1; vorher = z.punkte; }
        return h('tr', null, h('td', null, rang), h('td', null, z.name), h('td', { class: 'zahl' }, z.runden), h('td', { class: 'zahl' }, h('b', null, z.punkte)));
      }))));
}
