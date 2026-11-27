// Startseite: Code vom Beamer eingeben, Link zur Leitung.
import { h, logo, marke, svg } from '../ui.js';
import { T } from '../texte.js';

export const UHRZEICHEN = `<svg class="uhrzeichen" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="none" stroke="#B6633F" stroke-width="2.5"/><path d="M32 14v18l12 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function zeige(wurzel, ctx) {
  const feld = h('input', { class: 'codefeld', inputmode: 'numeric', autocomplete: 'off', maxlength: '6', placeholder: '000000', 'aria-label': T('start.codeLabel') });
  const fehler = h('p', { class: 'fehler', role: 'alert' });
  const form = h('form', {
    class: 'codeform',
    onsubmit: e => {
      e.preventDefault();
      const code = feld.value.replace(/\D/g, '');
      if (code.length !== 6) { fehler.textContent = T('fehler.code'); return; }
      ctx.geh('#/t/' + code);
    },
  }, h('label', { class: 'lab' }, T('start.codeLabel')), feld, h('button', { class: 'knopf gross' }, T('start.beitreten')), fehler);

  wurzel.append(h('div', { class: 'startseite' },
    marke(),
    form,
    ctx.demo ? h('p', { class: 'demohinweis' }, T('allg.demo')) : null,
    h('p', { class: 'fusslink' }, h('a', { href: '#/leitung' }, T('start.leitung'))),
    logo('weiss')));
  wurzel.querySelector('.marke').prepend(svg(UHRZEICHEN));
  feld.focus();
}
