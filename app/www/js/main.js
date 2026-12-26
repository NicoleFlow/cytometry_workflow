import { render, useEffect, useReducer, useRef } from '../vendor/htm-preact.js';
import { html, Button } from './ui.js';
import { state, subscribe, connect, go, saveMatrix, unsaved, update, waiting } from './store.js';
import { Files } from './files.js';
import { Cells } from './cells.js';
import { Scales } from './scales.js';
import { Compensation } from './compensation.js';
import { Populations } from './populations.js';
import { Plots } from './plots.js';

const PAGES = { Files, Cells, Scales, Compensation, Populations, Plots };

function App() {
  const [, redraw] = useReducer((n) => n + 1, 0);
  useEffect(() => subscribe(redraw), []);
  const main = useRef(null), before = useRef(state.page);
  useEffect(() => {
    if (before.current !== state.page) { const h = main.current.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    before.current = state.page;
  });
  const Page = PAGES[state.page];
  return html`
    <header class="top">
      <span class="top__name">Cytometry workflow</span>
      <span class="top__busy" role="status">${state.busy && `${state.busy} …`}</span>
      <nav class="wa-stepnav" aria-label="Workflow steps"><ol>
        ${Object.keys(PAGES).map((name, i) => html`<li key=${name}><a href=${`#${name}`} aria-current=${name === state.page ? 'step' : null}
          aria-disabled=${i && !state.session ? 'true' : null} tabindex=${i && !state.session ? -1 : null}
          onClick=${(e) => { e.preventDefault(); if (!i || state.session) go(name); }}><span class="wa-stepnav__n">${i + 1}</span>${name}</a></li>`)}
      </ol></nav>
    </header>
    ${state.ended && html`<div class="wa-callout wa-callout--neutral bar" role="alert"><p class="wa-callout__title">The connection to R has ended</p>
      <p class="wa-callout__body">Start the app in R again, then reload this page. Settings you did not export are lost.</p></div>`}
    ${state.problem && html`<div class="wa-callout wa-callout--neutral bar" role="alert"><div class="row row--split">
      <div><p class="wa-callout__title">That didn't work</p><p class="wa-callout__body">${state.problem}</p></div>
      <${Button} onClick=${() => update({ problem: '' })}>Close<//></div></div>`}
    ${state.page !== 'Compensation' && unsaved() && html`<div class="wa-callout wa-callout--neutral bar"><div class="row row--split">
      <div><p class="wa-callout__title">Your changes to the compensation matrix are not saved</p>
      <p class="wa-callout__body">The plots here still use the matrix from before.</p></div>
      <div class="row"><${Button} onClick=${saveMatrix}>Save matrix<//>
      <${Button} kind="text" onClick=${() => update({ draft: state.matrices })}>Discard the changes<//></div></div></div>`}
    <main ref=${main} aria-busy=${String(waiting())}><${Page} /></main>`;
}

render(html`<${App} />`, document.getElementById('app'));
if (window.Shiny && window.Shiny.initializedPromise) window.Shiny.initializedPromise.then(connect);
else window.jQuery(document).on('shiny:connected', connect);
