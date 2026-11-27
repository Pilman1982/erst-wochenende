// Handy eines Teams: beitreten → warten → Etappen → Wochenend-Code → Wochenende.
// Das Handy entscheidet nichts selbst: Es schickt Eingaben und zeigt den Stand, den der Laptop zurückschreibt.
import { h, leere, svg, zeitText, rueckfrage, fehlerText, fachBand, marke } from '../ui.js';
import { T } from '../texte.js';
import { TIPP_MS, FEHLVERSUCH_MS, FALSCHER_CODE_MS } from '../logik/regeln.js';
import { naechsterCheck } from '../logik/waechter.js';
import { wartetAufUrteil, rueckmeldung, heileGesendet } from '../logik/handy.js';
import { eingabeFuer } from './etappen.js';
import { UHRZEICHEN } from './start.js';

const LEERER_STAND = { aktuell: 0, geloestMs: [], stuecke: [], tipps: {}, fehlversuche: [], strafeMs: 0, gesperrtBisMs: null, fertig: false, zeitMs: null, anzahlEingaben: 0 };
const min = ms => Math.round(ms / 60_000);

// Im Demo-Modus spielen mehrere Fenster desselben Browsers als «Handys»: Dort merkt sich jedes Fenster sein Team selbst.
function speicher(demo) {
  const ort = demo ? globalThis.sessionStorage : globalThis.localStorage;
  try { ort.setItem('ew-test', '1'); ort.removeItem('ew-test'); return ort; }
  catch { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
}

export function zeige(wurzel, ctx, code) {
  const { store } = ctx;
  const lager = speicher(ctx.demo);
  const schluesselName = `ew-${code}-schluessel`;
  const seite = h('div', { class: 'handy' });
  wurzel.append(seite);
  const abbau = [];

  // Übernahme von einem anderen Handy: ?k=<schlüssel>
  const such = new URLSearchParams(location.search);
  if (such.get('k')) {
    lager.setItem(schluesselName, such.get('k'));
    lager.setItem(`ew-${code}-${such.get('k')}-gesendet`, '-1');
    such.delete('k');
    const rest = such.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  }

  let schluessel = lager.getItem(schluesselName);
  let spiel, team, inhalt = null, inhaltLaedt = false;
  let gesendet = 0;
  let zuletztGesendet = 0;        // Date.now() der letzten eigenen Eingabe
  let bildschirm = '';            // Kennung des gezeichneten Bildschirms; nur bei Wechsel neu zeichnen
  let letzterStand = null, meldungText = null;
  let letzteAenderung = Date.now();
  const entwuerfe = new Map();
  const dynamisch = { uhr: null, strafe: null, pruefen: null, meldung: null };

  const gesendetName = () => `ew-${code}-${schluessel}-gesendet`;
  const ladeGesendet = () => { gesendet = Number(lager.getItem(gesendetName()) || 0); };
  const merkeGesendet = () => lager.setItem(gesendetName(), String(gesendet));
  if (schluessel) ladeGesendet();

  let teamAbo = null;
  function aboTeam() {
    teamAbo?.();
    teamAbo = schluessel ? store.team.beobachten(code, schluessel, t => neuesTeam(t)) : null;
  }
  abbau.push(() => teamAbo?.());

  abbau.push(store.spiel.beobachten(code, s => neuesSpiel(s)));
  aboTeam();

  function neuesSpiel(s) {
    if (s && spiel && JSON.stringify(s) === JSON.stringify(spiel)) return;
    spiel = s;
    letzteAenderung = Date.now();
    if (s && s.status !== 'warten' && !inhalt && !inhaltLaedt) {
      inhaltLaedt = true;
      store.spiel.handyInhalt(code).then(i => { inhalt = i; zeichne(); }).catch(() => {}).finally(() => { inhaltLaedt = false; });
    }
    zeichne();
  }

  function neuesTeam(t) {
    if (t === null && schluessel) {
      // Schlüssel aus einem früheren Spiel: vergessen und neu beitreten
      lager.removeItem(schluesselName);
      schluessel = null;
      team = null;
      zeichne();
      return;
    }
    if (team && JSON.stringify(t) === JSON.stringify(team)) return;
    const neuerStand = t?.stand || null;
    if (gesendet === -1) { gesendet = neuerStand?.anzahlEingaben ?? 0; merkeGesendet(); }
    const r = rueckmeldung(letzterStand, neuerStand);
    if (r) meldungText = r;
    letzterStand = neuerStand;
    team = t;
    letzteAenderung = Date.now();
    zeichne();
  }

  // ----- Wächter -----
  let wecker = null;
  function planeCheck(aufgewacht = false) {
    clearTimeout(wecker);
    const warte = naechsterCheck({
      sichtbar: document.visibilityState !== 'hidden', status: spiel?.status, aufgewacht,
      wartetAufUrteil: !!team && wartetAufUrteil(gesendet, team.stand), letzteAenderungMs: letzteAenderung, jetztMs: Date.now(),
    });
    if (warte === null) return;
    wecker = setTimeout(nachsehen, warte);
  }
  async function nachsehen() {
    try {
      const [s, t] = await Promise.all([store.spiel.nachsehen(code), schluessel ? store.team.nachsehen(code, schluessel) : null]);
      const veraltet = (s && spiel && s.status !== spiel.status) || (t && team && JSON.stringify(t.stand) !== JSON.stringify(team.stand));
      if (s) neuesSpiel({ ...spiel, ...s });
      if (t) neuesTeam({ ...team, ...t });
      if (t && gesendet > 0) {
        // Eingabe verloren gegangen (Seite neu geladen, bevor sie beim Server war)? Dann gilt der Stand vom Server.
        const geheilt = heileGesendet(gesendet, t.stand, Date.now() - zuletztGesendet);
        if (geheilt !== gesendet) { gesendet = geheilt; merkeGesendet(); aktualisiereDynamisch(); }
      }
      if (veraltet) store.verbindungNeu();
    } catch { /* nächster Versuch beim nächsten Takt */ }
    letzteAenderung = Date.now();
    planeCheck();
  }
  const sichtbarkeit = () => planeCheck(document.visibilityState === 'visible');
  const online = () => planeCheck(true);
  document.addEventListener('visibilitychange', sichtbarkeit);
  window.addEventListener('online', online);
  abbau.push(() => { clearTimeout(wecker); document.removeEventListener('visibilitychange', sichtbarkeit); window.removeEventListener('online', online); });

  // ----- Takt für Uhr und Sperre -----
  const takt = setInterval(aktualisiereDynamisch, 250);
  abbau.push(() => clearInterval(takt));

  // ----- Zeichnen -----
  function stand() { return team?.stand || LEERER_STAND; }

  function kennung() {
    if (spiel === undefined) return 'laedt';
    if (spiel === null) return 'nichtGefunden';
    if (!schluessel) return 'beitreten|' + spiel.status + '|' + JSON.stringify(spiel.rangliste?.map(r => r.mitglieder)) + '|' + spiel.personen?.length;
    if (!team) return 'laedtTeam';
    if (team.ersetzt) return 'ersetzt';
    if (spiel.status === 'warten') return 'warten';
    if (!inhalt) return 'laedtInhalt';
    const s = stand();
    if (s.fertig) return 'fertig|' + spiel.status + '|' + (spiel.status === 'beendet' ? JSON.stringify(spiel.rangliste) : '');
    if (spiel.status === 'beendet') return 'vorbei|' + JSON.stringify(spiel.rangliste);
    return `etappe|${s.aktuell}|${Object.keys(s.tipps).sort().join(',')}|${s.stuecke.length}`;
  }

  function zeichne() {
    const k = kennung();
    if (k !== bildschirm) {
      bildschirm = k;
      Object.keys(dynamisch).forEach(x => { dynamisch[x] = null; });
      leere(seite);
      seite.classList.toggle('wochenende', k.startsWith('fertig'));
      const art = k.split('|')[0];
      ({
        laedt: () => seite.append(h('p', { class: 'mitte' }, T('allg.laedt'))),
        laedtTeam: () => seite.append(h('p', { class: 'mitte' }, T('allg.laedt'))),
        laedtInhalt: () => seite.append(h('p', { class: 'mitte' }, T('allg.laedt'))),
        nichtGefunden: () => seite.append(kopfOhneTeam(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' }, h('p', null, T('fehler.nichtGefunden')), h('a', { class: 'knopf', href: '#/' }, T('allg.zurueck'))))),
        beitreten: zeichneBeitreten,
        warten: zeichneWarten,
        ersetzt: () => seite.append(kopf(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' }, h('p', { class: 'stark' }, T('handy.ersetzt'))))),
        fertig: zeichneFertig,
        vorbei: zeichneVorbei,
        etappe: zeichneEtappe,
      })[art]();
    }
    aktualisiereDynamisch();
    planeCheck();
  }

  function kopfOhneTeam() {
    return h('header', { class: 'h-kopf' }, marke(true));
  }

  function kopf() {
    dynamisch.uhr = h('span');
    dynamisch.strafe = h('small');
    return h('header', { class: 'h-kopf' }, h('span', { class: 'team' }, team?.name || ''),
      spiel?.start ? h('span', { class: 'uhr' }, dynamisch.uhr, dynamisch.strafe) : null);
  }

  function aktualisiereDynamisch() {
    const s = stand();
    const jetzt = store.jetzt();
    if (dynamisch.uhr && spiel?.start) {
      const bis = s.fertig ? s.fertigMs : (spiel.ende ?? jetzt);
      dynamisch.uhr.textContent = zeitText(bis - spiel.start + s.strafeMs);
      dynamisch.strafe.textContent = s.strafeMs ? T('handy.strafe', { zeit: zeitText(s.strafeMs) }) : '';
    }
    if (dynamisch.pruefen) {
      const { knopf, text, istCode } = dynamisch.pruefen;
      const wartet = wartetAufUrteil(gesendet, team?.stand);
      const sperre = s.gesperrtBisMs && s.gesperrtBisMs > jetzt ? Math.ceil((s.gesperrtBisMs - jetzt) / 1000) : 0;
      knopf.disabled = wartet || sperre > 0;
      knopf.textContent = wartet ? T('handy.wirdGeprueft') : sperre ? T('handy.gesperrt', { s: sperre }) : text;
      if (dynamisch.meldung) {
        const m = meldungText;
        const zeigen = !wartet && m && !(m.art === 'richtig' && istCode);
        dynamisch.meldung.className = 'rueckmeldung ' + (zeigen ? (m.art === 'richtig' ? 'richtig' : 'falsch') : 'versteckt');
        dynamisch.meldung.textContent = !zeigen ? '' : m.art === 'richtig' ? T('handy.richtig', { stueck: m.stueck })
          : m.art === 'falscherCode' ? T('handy.falscherCode', { min: min(FALSCHER_CODE_MS) }) : T('handy.falsch', { min: min(FEHLVERSUCH_MS) });
      }
    }
  }

  async function schicke(eingabe) {
    meldungText = null;
    gesendet++;
    zuletztGesendet = Date.now();
    merkeGesendet();
    aktualisiereDynamisch();
    try { await store.team.eingeben(code, schluessel, eingabe); }
    catch (e) {
      gesendet--; merkeGesendet();
      meldungText = null;
      if (dynamisch.meldung) { dynamisch.meldung.className = 'rueckmeldung falsch'; dynamisch.meldung.textContent = fehlerText(e); }
    }
    letzteAenderung = Date.now();
    planeCheck();
  }

  // ----- Beitreten -----
  function zeichneBeitreten() {
    if (spiel.status === 'beendet') {
      seite.append(kopfOhneTeam(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' }, h('p', null, T('fehler.beendet')))));
      return;
    }
    const vergeben = new Set((spiel.rangliste || []).flatMap(r => r.mitglieder || []));
    const gewaehlt = new Set();
    const name = h('input', { class: 'feld', maxlength: '24', autocomplete: 'off' });
    const fehler = h('p', { class: 'fehler', role: 'alert' });
    const chips = h('div', { class: 'chips' }, (spiel.personen || []).map(p => {
      const c = h('button', {
        type: 'button', class: 'chip', disabled: vergeben.has(p), title: vergeben.has(p) ? T('handy.vergeben') : null,
        onclick: () => {
          if (gewaehlt.has(p)) gewaehlt.delete(p); else if (gewaehlt.size < 3) gewaehlt.add(p);
          c.classList.toggle('an', gewaehlt.has(p));
        },
      }, p);
      return c;
    }));
    const knopf = h('button', { class: 'knopf gross' }, T('handy.beitreten'));
    const form = h('form', {
      onsubmit: async e => {
        e.preventDefault();
        fehler.textContent = '';
        if (!gewaehlt.size) { fehler.textContent = T('fehler.keinePerson'); return; }
        knopf.disabled = true;
        try {
          schluessel = await store.team.beitreten(code, { name: name.value, mitglieder: [...gewaehlt] });
          lager.setItem(schluesselName, schluessel);
          gesendet = 0; merkeGesendet();
          aboTeam();
        } catch (err) { fehler.textContent = fehlerText(err); knopf.disabled = false; }
      },
    }, h('label', null, h('span', { class: 'lab' }, T('handy.teamname')), name),
    h('span', { class: 'lab', style: 'margin-top:16px' }, T('handy.wer')), chips, knopf, fehler);
    seite.append(kopfOhneTeam(), h('div', { class: 'h-in' },
      h('div', { class: 'karte' }, h('h2', { style: 'font-family:var(--serif);font-weight:500;margin:0 0 4px' }, T('handy.beitretenTitel')),
        h('p', { class: 'hilfe' }, spiel.titel), form),
      h('p', { class: 'hilfe' }, T('handy.regel'))));
  }

  function zeichneWarten() {
    seite.append(kopf(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' },
      svg(UHRZEICHEN.replace('stroke="#fff"', 'stroke="#001436"')),
      h('h2', null, T('handy.dabei')), h('p', null, T('handy.warten')),
      h('p', { class: 'hilfe', style: 'margin-top:16px' }, T('handy.regel')))));
  }

  // ----- Etappe und Schluss -----
  function stueckReihe(s) {
    const n = inhalt.etappen.length;
    return h('div', null, h('span', { class: 'lab' }, T('handy.stuecke')),
      h('div', { class: 'stuecke' }, Array.from({ length: n }, (_, i) => h('span', { class: 'stueck' + (s.stuecke[i] ? '' : ' leer') }, s.stuecke[i] || '?'))));
  }

  function zeichneEtappe() {
    const s = stand();
    const n = inhalt.etappen.length;
    const meldung = h('div', { class: 'rueckmeldung versteckt', role: 'status' });
    dynamisch.meldung = meldung;
    const teile = [h('details', { class: 'szene karte', open: s.aktuell === 0 && !s.stuecke.length }, h('summary', null, T('handy.szene')), h('p', null, inhalt.szene)), stueckReihe(s)];

    if (s.aktuell >= n) {
      // Schluss: Wochenend-Code
      const entwurf = entwuerfe.get('code') || {};
      entwuerfe.set('code', entwurf);
      const feld = h('input', { class: 'feld codeeingabe', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: entwurf.text || '', 'aria-label': T('handy.codeFeld'), oninput: () => { entwurf.text = feld.value; } });
      const knopf = h('button', { class: 'knopf gross', onclick: () => { if (feld.value.trim()) schicke({ art: 'code', etappe: n, stufe: 0, wert: feld.value.trim() }); } }, T('handy.codeKnopf'));
      dynamisch.pruefen = { knopf, text: T('handy.codeKnopf'), istCode: true };
      teile.push(h('div', { class: 'karte etappe' },
        h('h2', null, T('handy.schlussTitel')),
        inhalt.schluss.beamer ? h('div', { class: 'beamerkasten' }, T('handy.schlussBeamer')) : h('p', { class: 'auftrag' }, inhalt.schluss.hinweis),
        h('label', null, h('span', { class: 'lab' }, T('handy.codeFeld')), feld),
        h('div', { class: 'aktionen' }, meldung, knopf)));
      seite.append(kopf(), h('div', { class: 'h-in' }, teile));
      return;
    }

    const e = inhalt.etappen[s.aktuell];
    const entwurf = entwuerfe.get(s.aktuell) || {};
    entwuerfe.set(s.aktuell, entwurf);
    const eingabe = eingabeFuer(e, entwurf);
    const knopf = h('button', {
      class: 'knopf gross',
      onclick: () => {
        const w = eingabe.wert();
        if (w === null) { eingabe.feld?.focus(); return; }
        schicke({ art: 'versuch', etappe: s.aktuell, stufe: 0, wert: w });
      },
    }, T('handy.pruefen'));
    dynamisch.pruefen = { knopf, text: T('handy.pruefen'), istCode: false };

    const tipps = [];
    for (let stufe = 1; stufe <= e.tippAnzahl; stufe++) {
      const text = s.tipps[`${s.aktuell}-${stufe}`];
      if (text !== undefined) tipps.push(h('div', { class: 'tipp' }, h('b', null, T('handy.tipp', { stufe }) + ': '), text));
    }
    const tippKnoepfe = [];
    for (let stufe = 1; stufe <= e.tippAnzahl; stufe++) {
      if (s.tipps[`${s.aktuell}-${stufe}`] !== undefined) continue;
      const moeglich = stufe === 1 || s.tipps[`${s.aktuell}-${stufe - 1}`] !== undefined;
      const minuten = min(TIPP_MS[stufe - 1]);
      tippKnoepfe.push(h('button', {
        class: 'knopf leise klein', disabled: !moeglich,
        onclick: async () => {
          if (await rueckfrage(T('handy.tippFrage', { stufe, minuten }), T('handy.tippJa'))) schicke({ art: 'tipp', etappe: s.aktuell, stufe, wert: null });
        },
      }, T('handy.tippKnopf', { stufe, minuten })));
    }

    teile.push(h('div', { class: 'karte etappe' },
      h('div', { class: 'etappe-kopf' }, h('span', { class: 'lab' }, T('handy.etappe', { nr: s.aktuell + 1, von: n })), fachBand(e.fach)),
      h('h2', null, e.titel),
      h('p', { class: 'auftrag' }, e.auftrag),
      e.beamer ? h('div', { class: 'beamerkasten' }, T('handy.beamerHinweis', { titel: e.beamer.titel })) : null,
      eingabe.el,
      h('div', { class: 'aktionen' }, meldung, knopf, tipps, tippKnoepfe.length ? h('div', { class: 'tippzeile' }, tippKnoepfe) : null)));
    seite.append(kopf(), h('div', { class: 'h-in' }, teile));
  }

  // ----- Wochenende und Ende -----
  function rangText() {
    const rl = spiel.rangliste || [];
    const r = rl.find(x => x.teamId === team.teamId);
    return r ? T('handy.rang', { rang: r.rang, von: rl.length }) : '';
  }

  function zeichneFertig() {
    const s = stand();
    seite.append(kopf(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' },
      svg(`<svg class="sonne" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="66" r="26" fill="#A8842C"/>${Array.from({ length: 12 }, (_, i) => {
        const w = (i * 30) * Math.PI / 180;
        return `<line x1="${60 + Math.cos(w) * 36}" y1="${66 + Math.sin(w) * 36}" x2="${60 + Math.cos(w) * 48}" y2="${66 + Math.sin(w) * 48}" stroke="#d8a889" stroke-width="3" stroke-linecap="round"/>`;
      }).join('')}<rect x="0" y="92" width="120" height="28" fill="#001436"/><line x1="10" y1="92" x2="110" y2="92" stroke="#B6633F" stroke-width="2"/></svg>`),
      h('h2', null, T('handy.wochenende')),
      h('div', { class: 'zeit' }, zeitText(s.zeitMs)),
      s.strafeMs ? h('p', null, T('handy.strafe', { zeit: zeitText(s.strafeMs) })) : null,
      spiel.status === 'beendet' ? h('p', { class: 'stark' }, rangText()) : null,
      h('p', null, T('handy.aufBeamer')))));
    if (!sessionStorage.getItem(`ew-${code}-konfetti`)) {
      sessionStorage.setItem(`ew-${code}-konfetti`, '1');
      const farben = ['#B6633F', '#A8842C', '#ffffff', '#7fb3c6'];
      const k = h('div', { class: 'konfetti', 'aria-hidden': 'true' }, Array.from({ length: 60 }, (_, i) => h('i', {
        style: `left:${Math.random() * 100}%;background:${farben[i % 4]};animation-delay:${Math.random() * 0.8}s;animation-duration:${2.2 + Math.random() * 1.6}s`,
      })));
      document.body.append(k);
      setTimeout(() => k.remove(), 4500);
    }
  }

  function zeichneVorbei() {
    const s = stand();
    seite.append(kopf(), h('div', { class: 'h-in' }, h('div', { class: 'mitte' },
      h('h2', null, T('handy.vorbei')),
      h('p', { class: 'stark' }, rangText()),
      h('p', null, T('handy.nichtFertig', { geloest: s.stuecke.length, von: inhalt.etappen.length })),
      h('p', null, T('handy.aufBeamer')))));
  }

  zeichne();
  return () => { for (const f of abbau.reverse()) { try { f(); } catch (e) { console.error(e); } } };
}
