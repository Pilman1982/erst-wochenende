// Beamer und Schiedsrichter: läuft auf dem Laptop der Leitung.
// Warten (QR-Code, Teams) → Läuft (Freitagsuhr, Teamzeilen, Angaben nur hier) → Beendet (Podest, Auflösung, Semesterwertung).
// Der Laptop rechnet bei jeder neuen Eingabe alle Stände neu (berechneAlles) und schreibt nur, was sich geändert hat.
import { h, leere, svg, zeitText, rueckfrage, fenster, meldung, fehlerText, fachBand } from '../ui.js';
import { T } from '../texte.js';
import { qrSvg } from '../qr.js';
import ton from '../ton.js';
import { berechneAlles, geaenderte, gleich, wertungsEintrag } from '../logik/leitung-schleife.js';
import { semesterTabelleHtml } from './leitung.js';
import { UHRZEICHEN } from './start.js';

export function zeige(wurzel, ctx, code) {
  const { store } = ctx;
  const seite = h('div', { class: 'beamer' });
  wurzel.append(seite);
  const abbau = [];
  let gestartet = false;

  abbau.push(store.leitung.beobachten(konto => {
    if (!konto) {
      leere(seite).append(h('div', { class: 'b-in mitte-b' }, h('p', null, T('fehler.verboten')),
        h('a', { class: 'knopf', href: '#/leitung' }, T('beamer.zurLeitung'))));
      return;
    }
    if (!gestartet) { gestartet = true; starte().catch(e => leere(seite).append(h('p', { class: 'laedt' }, fehlerText(e)))); }
  }));

  async function starte() {
    let spiel = null, runde = null, teams = [], eingaben = [];
    let phase = null, schritt = 0;          // Phase im beendeten Spiel: podest, aufloesung, wertung
    let fertigeBekannt = null;               // für den Ton, wenn ein Team ins Wochenende kommt
    let rechnenGeplant = null, wertungGespeichert = null;
    const uhrElemente = new Set();
    const takt = setInterval(() => {
      if (!spiel?.start) return;
      const bis = spiel.ende ?? store.jetzt();
      for (const el of uhrElemente) el.textContent = zeitText(bis - spiel.start);
    }, 250);
    abbau.push(() => clearInterval(takt));
    abbau.push(() => ton.stopp());

    const taste = e => {
      if (e.code !== 'Space' || spiel?.status !== 'beendet' || e.target.closest?.('input,textarea,select,dialog')) return;
      e.preventDefault(); weiter();
    };
    document.addEventListener('keydown', taste);
    abbau.push(() => document.removeEventListener('keydown', taste));

    abbau.push(store.spiel.beobachten(code, async s => {
      if (!s) { leere(seite).append(h('p', { class: 'laedt' }, T('fehler.nichtGefunden'))); return; }
      const vorher = spiel?.status;
      spiel = s;
      if (!runde) runde = await store.runden.lade(s.rundeId);
      if (vorher !== 'beendet' && s.status === 'beendet') { phase = 'podest'; schritt = 0; ton.spiele('podest'); }
      plane();
      zeichne();
    }));
    abbau.push(store.leitung.teamsBeobachten(code, l => { teams = l; plane(); if (spiel?.status === 'warten') zeichne(); }));
    abbau.push(store.leitung.eingabenBeobachten(code, l => { eingaben = l; plane(); }));
    abbau.push(() => clearTimeout(rechnenGeplant));

    // ----- Schiedsrichter -----
    function plane() {
      clearTimeout(rechnenGeplant);
      rechnenGeplant = setTimeout(rechne, 150);
    }
    async function rechne() {
      if (!spiel || !runde) return;
      const { staende, rangliste } = berechneAlles(runde, spiel, teams, eingaben);
      const neu = geaenderte(teams, staende);
      // Vergleich mit sortierten Feldern: Firestore liefert Felder sortiert zurück; ein Textvergleich schriebe endlos.
      const rangNeu = !gleich(rangliste, spiel.rangliste || []);
      if (neu.length || rangNeu) {
        try { await store.leitung.schreibeStaende(code, neu, rangNeu ? rangliste : null); }
        catch (e) { meldung(fehlerText(e)); }
      }
      const fertige = new Set(rangliste.filter(r => r.fertig).map(r => r.teamId));
      if (fertigeBekannt && [...fertige].some(id => !fertigeBekannt.has(id))) ton.effekt('richtig');
      fertigeBekannt = fertige;
      // Wertung bei jeder Änderung neu speichern (gleiche Kennung = überschreiben): Späte Eingaben und die
      // endgültige Zeit des Servers kommen so noch hinein.
      if (spiel.status === 'beendet' && Number.isFinite(spiel.ende)) {
        const eintrag = wertungsEintrag(runde, spiel, rangliste);
        if (!gleich(eintrag, wertungGespeichert)) {
          try { await store.wertung.speichere(spiel.klasseId, code, eintrag); wertungGespeichert = eintrag; }
          catch (e) { meldung(fehlerText(e)); }
        }
      }
    }

    // ----- Zeichnen -----
    function kopf(...knoepfe) {
      const stumm = h('button', { class: 'knopf leise klein', onclick: () => { ton.stumm = !ton.stumm; stumm.textContent = ton.stumm ? T('allg.stumm') : T('allg.ton'); } }, ton.stumm ? T('allg.stumm') : T('allg.ton'));
      return h('header', { class: 'b-kopf' }, h('div', { class: 'titel' }, spiel.titel), h('div', { class: 'knoepfe' }, ...knoepfe, stumm));
    }

    function zeichne() {
      if (!spiel || !runde) return;
      uhrElemente.clear();
      leere(seite);
      if (spiel.status === 'warten') zeichneWarten();
      else if (spiel.status === 'laeuft') zeichneLaeuft();
      else zeichneBeendet();
    }

    function zeichneWarten() {
      const start = h('button', {
        class: 'knopf gross', disabled: !teams.length,
        onclick: async () => { ton.wecke(); ton.spiele('gong'); start.disabled = true; try { await store.spiel.starten(code); } catch (e) { meldung(fehlerText(e)); start.disabled = false; } },
      }, T('beamer.start'));
      const sichtbar = teams.filter(t => !t.ersetzt);
      seite.append(kopf(),
        h('div', { class: 'b-in b-warten' },
          h('div', { class: 'qrkarte', onclick: () => { ton.wecke(); ton.spiele('warteraum'); } },
            svg(qrSvg(ctx.beitrittsAdresse(code))),
            h('p', { class: 'lab', style: 'margin-top:12px' }, T('beamer.scannen')),
            h('p', { class: 'gross' }, code)),
          h('div', null,
            h('p', { class: 'b-szene' }, runde.szene),
            h('p', { class: 'regelband' }, T('beamer.regel')),
            h('div', { class: 'zone' }, h('h3', null, `${T('beamer.teams')} · ${sichtbar.length}`)),
            h('div', { class: 'teamwolke' }, sichtbar.length ? sichtbar.map(t => h('span', null, t.name)) : h('em', null, T('beamer.keineTeams'))),
            start)));
    }

    function zeichneLaeuft() {
      const uhr = h('span');
      uhrElemente.add(uhr);
      const beenden = h('button', {
        class: 'knopf leise klein',
        onclick: async () => { if (await rueckfrage(T('beamer.beendenFrage'), T('beamer.beendenJa'))) await store.spiel.beenden(code).catch(e => meldung(fehlerText(e))); },
      }, T('beamer.beenden'));
      const zeilen = h('div', { class: 'zone' });
      seite.append(kopf(beenden),
        h('div', { class: 'b-in b-laeuft' },
          h('div', null, h('div', { class: 'freitagsuhr' }, h('small', null, T('handy.uhr')), uhr), zeilen),
          h('div', { class: 'angaben' }, angaben())));
      const aktualisiere = () => {
        leere(zeilen);
        const rl = spiel.rangliste || [];
        const fertig = rl.filter(r => r.fertig), offen = rl.filter(r => !r.fertig);
        if (fertig.length) zeilen.append(h('h3', null, T('beamer.imWochenende')), h('div', { class: 'teamzeilen' }, fertig.map(teamzeile)));
        if (offen.length) zeilen.append(h('h3', null, T('beamer.nochAmArbeiten')), h('div', { class: 'teamzeilen' }, offen.map(teamzeile)));
      };
      aktualisiere();
    }

    function teamzeile(r) {
      const punkte = runde.etappen.map((e, i) => h('i', { class: i < r.geloest ? e.fach.toLowerCase() : null }));
      punkte.push(h('i', { class: 'code' + (r.fertig ? ' an' : '') }));
      const uebertragen = r.fertig ? null : h('button', {
        class: 'knopf leise klein', title: T('beamer.uebertragen'),
        onclick: async () => {
          const t = teams.find(x => x.teamId === r.teamId && !x.ersetzt);
          if (!t || !(await rueckfrage(T('beamer.uebertragenFrage', { name: r.name }), T('beamer.uebertragenJa')))) return;
          try {
            const neu = await store.leitung.teamUebertragen(code, t.schluessel);
            // Der Laptop hängt am Beamer: Der QR-Code erscheint erst auf Klick und verschwindet nach 30 Sekunden.
            const platz = h('div', { class: 'qr' });
            const zeigen = h('button', {
              class: 'knopf',
              onclick: () => {
                zeigen.remove();
                platz.append(svg(qrSvg(ctx.beitrittsAdresse(code, neu))));
                setTimeout(() => d.close(), 30_000);
              },
            }, T('beamer.qrZeigen'));
            const d = fenster(h('p', null, T('beamer.uebertragenQr', { name: r.name })), h('p', { class: 'hilfe' }, T('beamer.qrWarnung')), platz, zeigen);
          } catch (e) { meldung(fehlerText(e)); }
        },
      }, '⇄');
      return h('div', { class: 'teamzeile' + (r.fertig ? ' fertig' : '') },
        h('span', { class: 'rang' }, r.fertig ? r.rang : ''),
        h('span', { class: 'name' }, r.name, h('small', null, r.mitglieder.join(', '))),
        h('span', { class: 'punkte' }, punkte),
        h('span', { class: 'strafe' }, r.strafeMs ? T('beamer.strafe', { zeit: zeitText(r.strafeMs) }) : ''),
        r.fertig ? h('span', { class: 'zeit' }, zeitText(r.zeitMs)) : (uebertragen || h('span')));
    }

    function angaben() {
      const kacheln = [];
      runde.etappen.forEach((e, i) => {
        if (!e.beamer) return;
        kacheln.push(h('div', { class: 'angabe' }, h('span', { class: 'lab' }, T('beamer.etappeKurz', { nr: i + 1 }), ' · ', fachBand(e.fach)),
          h('h4', null, e.beamer.titel), h('ul', null, e.beamer.zeilen.map(z => h('li', null, z)))));
      });
      if (runde.schluss.beamer) {
        kacheln.push(h('div', { class: 'angabe' }, h('span', { class: 'lab' }, T('beamer.schluss')), h('h4', null, runde.schluss.hinweis)));
      }
      if (!kacheln.length) return [];
      return [h('div', { class: 'zone' }, h('h3', { style: 'margin-top:0' }, T('beamer.angaben'))), ...kacheln];
    }

    // ----- Beendet -----
    function weiter() {
      if (phase === 'podest') { phase = 'aufloesung'; schritt = 0; }
      else if (phase === 'aufloesung') { if (schritt < runde.etappen.length) schritt++; else phase = 'wertung'; }
      zeichne();
    }

    function zeichneBeendet() {
      const knopf = phase === 'wertung' ? h('a', { class: 'knopf', href: '#/leitung' }, T('beamer.zurLeitung')) : h('button', { class: 'knopf', onclick: weiter }, T('allg.weiter'));
      seite.append(kopf());
      const inhalt = h('div', { class: 'b-in' });
      seite.append(inhalt, h('div', { class: 'b-fuss' }, h('span', null, T('beamer.vorbei')), knopf));
      if (phase === 'podest') inhalt.append(podest());
      else if (phase === 'aufloesung') inhalt.append(aufloesung(schritt));
      else {
        const platz = h('div', { class: 'aufloesung' }, h('h2', null, T('beamer.wertung')));
        inhalt.append(platz);
        Promise.all([store.wertung.liste(spiel.klasseId), store.klassen.liste()]).then(([runden, klassen]) => {
          const k = klassen.find(x => x.id === spiel.klasseId);
          platz.append(semesterTabelleHtml(k ? k.personen : spiel.personen, runden));
        }).catch(e => platz.append(h('p', null, fehlerText(e))));
      }
    }

    function podest() {
      const rl = (spiel.rangliste || []).filter(r => r.fertig);
      const platz = (r, k) => r ? h('div', { class: k }, h('div', { class: 'name' }, r.name), h('div', { class: 'zeit' }, zeitText(r.zeitMs)), h('div', { class: 'sockel' }, r.rang)) : h('div', { class: k });
      return h('div', { class: 'mitte-b' },
        svg(UHRZEICHEN), h('h2', { style: 'font-family:var(--serif);font-weight:500;font-size:clamp(28px,3vw,46px);margin:0' }, T('beamer.podest')),
        h('div', { class: 'podest' }, platz(rl[1], 'p2'), platz(rl[0], 'p1'), platz(rl[2], 'p3')),
        rl.length ? null : h('p', null, T('beamer.keineTeams')));
    }

    function aufloesung(i) {
      if (i >= runde.etappen.length) {
        return h('div', { class: 'aufloesung' }, h('div', { class: 'karte' },
          h('span', { class: 'lab' }, T('beamer.code5')), h('h2', null, runde.schluss.codes[0]), h('p', null, runde.schluss.hinweis)));
      }
      const e = runde.etappen[i];
      return h('div', { class: 'aufloesung' }, h('div', { class: 'karte' },
        h('span', { class: 'lab' }, `${T('beamer.aufloesung')} · ${T('beamer.etappeKurz', { nr: i + 1 })} · `, fachBand(e.fach)),
        h('h2', null, e.titel),
        h('p', null, e.auftrag),
        h('div', { class: 'loesung' }, h('b', null, T('beamer.loesung') + ': '), loesungText(e)),
        h('p', null, e.erklaerung),
        h('p', { class: 'hilfe' }, e.bezug)));
    }
  }

  return () => { for (const f of abbau.reverse()) { try { f(); } catch (e) { console.error(e); } } };
}

/** Lösung einer Etappe als lesbarer Text für die Auflösung. */
export function loesungText(e) {
  const d = e.daten || {}, l = e.loesung;
  switch (e.art) {
    case 'zahl': return `${l.werte.join(' oder ')}${d.einheit ? ' ' + d.einheit : ''}`;
    case 'text': return l.werte.join(' oder ');
    case 'mehrfach': return l.map(i => d.optionen[i]).join(' · ');
    case 'fehlerbild': return [...l].sort((a, b) => a - b).map(i => `${i + 1}. ${d.zeilen[i]}`).join(' · ');
    case 'zuordnen': return d.begriffe.map((b, i) => `${b} → ${d.gruppen[l[i]]}`).join(' · ');
    case 'reihenfolge': return d.elemente.join(' → ');
    default: return '';
  }
}

