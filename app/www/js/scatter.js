// The maximum of the forward and side scatter axes: a handle at the end of an axis, and number fields.
import { useState } from '../vendor/htm-preact.js';
import { html, Button, NumberField, Handle } from './ui.js';
import { state, scaleOf, setTop } from './store.js';
import { clamp, fmt, sig } from './maths.js';

// The end of the axis follows the pointer: towards the plot zooms in, away from it shows more.
export function TopHandle({ channel, axis }) {
  const [held, setHeld] = useState(null), now = scaleOf(channel).max;
  const to = (from, d) => setTop(channel, sig(from * (1 + clamp(d, -0.97, 3)), 3));
  const shift = held == null ? '' : axis === 'x' ? `transform: translateX(${held}px)` : `transform: translateY(${-held}px)`;
  return html`<span class="end" style=${shift}><${Handle} edge=${`${axis}max`} shape="bar" label=${`${channel} maximum`} value=${fmt(now)} now=${now} at=${1}
    onDrag=${((from) => (d, px) => { to(from, d); setHeld(px); })(now)} onEnd=${() => setHeld(null)}
    onStep=${(d) => { if (isFinite(d)) to(now, 0.01 * d); }} /></span>`;
}

// values(channel) gives one array per file with the values that are drawn.
export function TopFields({ channels, values, noun }) {
  const own = channels.some((c) => state.tops[c]);
  const above = Math.max(...channels.flatMap((c) => values(c).map((v) => {
    const max = scaleOf(c).max; let n = 0;
    for (const e of v) if (e > max) n++;
    return v.length ? n / v.length : 0;
  })));
  return html`<div class="tops"><div class="row" style="gap: 8px 20px">
      ${channels.map((c) => html`<label class="tops__field" key=${c}><span>${c} maximum</span>
        <${NumberField} id=${c === state.session.fsc ? 'fsc-max' : 'ssc-max'} text=${fmt(scaleOf(c).max)} accept=${(v) => v > 0} onValue=${(v) => setTop(c, v)} /></label>`)}
      ${own && html`<${Button} kind="text" onClick=${() => channels.forEach((c) => setTop(c, null))}>Automatic maximum<//>`}</div>
    ${above > 0.01 && html`<p class="muted small" role="status">In one file, about ${(100 * above).toFixed(0)} % of the ${noun} lie above a maximum. They are not drawn, but they still count.</p>`}</div>`;
}
