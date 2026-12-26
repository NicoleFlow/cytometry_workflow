// Components of the design system, plus the plot frame of the app.
import { html, useEffect, useLayoutEffect, useRef } from '../vendor/htm-preact.js';
import { ticks as ticksOf } from './maths.js';

export { html };

export const Button = ({ kind = 'secondary', children, ...rest }) =>
  html`<button type="button" class=${`wa-btn wa-btn--${kind}`} ...${rest}>${children}</button>`;

export const Tag = ({ tone, children }) => html`<span class=${`wa-tag wa-tag--${tone}`}>${children}</span>`;

export const Callout = ({ tone = 'neutral', title, children, ...rest }) => html`
  <div class=${`wa-callout wa-callout--${tone}`} ...${rest}>
    <p class="wa-callout__title">${title}</p><p class="wa-callout__body">${children}</p>
  </div>`;

export const Segmented = ({ label, value, options, onChange }) => html`
  <div class="wa-seg" role="group" aria-label=${label}>
    ${options.map((o) => html`<button type="button" class="wa-seg__option" key=${o.value}
      aria-pressed=${String(o.value === value)} onClick=${() => onChange(o.value)}>${o.label}</button>`)}
  </div>`;

export const Select = ({ id, label, value, options, onChange }) => html`
  <div class="wa-field"><label class="wa-field__label" for=${id}>${label}</label>
    <select id=${id} class="wa-select" value=${value} onChange=${(e) => onChange(e.target.value)}>
      ${options.map((o) => html`<option key=${o.value} value=${o.value} selected=${o.value === value}>${o.label}</option>`)}
    </select>
  </div>`;

export const Chip = ({ on, children, onClick }) =>
  html`<button type="button" class="wa-chip" aria-pressed=${String(on)} onClick=${onClick}>${children}</button>`;

export const Check = ({ on, onChange, children, ...rest }) => html`
  <label class="check"><input type="checkbox" checked=${on} onChange=${(e) => onChange(e.target.checked)} ...${rest} />${children}</label>`;

// Text field for a number. While the user types, the text stays as typed, and only valid numbers
// are passed on. On blur it shows the stored value again.
export function NumberField({ id, value, text, accept, onValue, empty, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (document.activeElement !== ref.current) ref.current.value = text; });
  const read = (e) => {
    const t = e.target.value.replace(/[,\s]/g, '');
    if (t === '') { if (empty) onValue(null); return; }
    const v = Number(t);
    if (isFinite(v) && accept(v)) onValue(v);
  };
  return html`<input ref=${ref} id=${id} class="wa-field__control num" type="text" inputmode="decimal"
    onInput=${read} onBlur=${() => { ref.current.value = text; }}
    onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} ...${rest} />`;
}

// --- Dragging ---

// Pointer drag in fractions of the plot frame. onMove gets (dx, dy) since the start, dy up.
export function dragging({ onStart, onMove, onEnd }) {
  return (e) => {
    if (e.button) return;
    e.preventDefault();
    const el = e.currentTarget, box = el.closest('.wa-plot__frame').getBoundingClientRect();
    const x = e.clientX, y = e.clientY;
    let moved = false, next = null, frame = 0;
    el.setPointerCapture(e.pointerId);
    if (el.focus) el.focus({ preventScroll: true });
    const run = () => { frame = 0; onMove(...next); };
    const move = (ev) => {
      next = [(ev.clientX - x) / box.width, (y - ev.clientY) / box.height, ev.clientX - x, y - ev.clientY];
      if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 2) return;
      if (!moved && onStart) onStart();
      moved = true;
      if (!frame) frame = requestAnimationFrame(run);
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      if (frame) { cancelAnimationFrame(frame); run(); }
      if (moved && onEnd) onEnd();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
}

// Calls fn with a number of steps: arrows 1, page keys 10, Home and End to the limits.
const steps = (vertical, fn) => (e) => {
  const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -Infinity, End: Infinity }[e.key];
  if (!d) return;
  e.preventDefault();
  fn(d);
};

// AxisHandle. edge: bottom, top or right, or xmax and ymax for the far end of an axis. shape: round, bar or cut. at: 0 to 1.
export function Handle({ edge = 'bottom', shape = 'round', at, label, value, now, onStart, onDrag, onStep, onEnd }) {
  const upright = edge === 'right' || edge === 'ymax', end = edge === 'xmax' || edge === 'ymax';
  const place = end ? '' : edge === 'right' ? `top: ${100 - 100 * at}%` : `left: ${100 * at}%`;
  return html`<button type="button" role="slider" aria-label=${label} aria-valuetext=${value} aria-valuenow=${now}
    aria-orientation=${upright ? 'vertical' : 'horizontal'}
    class=${`wa-handle wa-handle--${edge} wa-handle--${shape}`} style=${place}
    onPointerDown=${dragging({ onStart, onMove: (dx, dy, px, py) => onDrag(upright ? dy : dx, upright ? py : px), onEnd })}
    onKeyDown=${steps(upright, onStep)}>
    <span class="wa-handle__mark"></span><span class="wa-handle__tip">${label} ${value}</span></button>`;
}

// A square grip on a gate. onStep gets (dx, dy) in steps.
export function Grip({ x, y, label, cursor, add, drag, onStep, onRemove }) {
  const key = (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && onRemove) { e.preventDefault(); onRemove(); return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d) { e.preventDefault(); onStep(...d); }
  };
  // Where two grips overlap, the one closer to the middle of the plot is on top: it can still move.
  const top = 1 + Math.round(20 * (1 - 2 * Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)))) * 2 + (add ? 0 : 1);
  return html`<button type="button" class=${`grip${add ? ' grip--add' : ''}`} aria-label=${label}
    style=${`left: ${100 * x}%; top: ${100 - 100 * y}%; cursor: ${cursor}; z-index: ${top}`}
    onPointerDown=${dragging(drag)} onKeyDown=${key} onDblClick=${onRemove}><i></i></button>`;
}

// --- Plots ---

// Dots on a canvas. layers: [{x, y, color, alpha}], x and y are functions of the index.
export function Dots({ count, layers, max = 6000, size = 1.8 }) {
  const ref = useRef(null);
  const draw = () => {
    const c = ref.current;
    if (!c) return;
    const r = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const g = c.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    for (const l of layers) {
      const n = Math.min(l.count, max);
      g.fillStyle = l.color;
      g.globalAlpha = l.alpha;
      for (let i = 0; i < n; i++) {
        const x = l.x(i), y = l.y(i);
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) g.fillRect(x * w - size / 2, h - y * h - size / 2, size, size);
      }
    }
  };
  const latest = useRef(draw);
  latest.current = draw;
  useLayoutEffect(draw);
  useEffect(() => {
    const o = new ResizeObserver(() => latest.current());
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return html`<canvas ref=${ref} aria-hidden="true"></canvas>`;
}

export const TicksX = ({ scale }) => html`<div class="wa-plot__ticks" aria-hidden="true">
  ${ticksOf(scale).map((t) => html`<span key=${t.label} style=${`left: ${100 * t.p}%`}>${t.label}</span>`)}</div>`;

// Square dot plot with both axes named. children go inside the frame.
export const PlotXY = ({ xScale, yScale, xName, yName, label, wide, children }) => html`
  <div class="plot-xy">
    <span class="plot-xy__name">${yName}</span>
    <div class="yticks" aria-hidden="true">${yScale && ticksOf(yScale).map((t) => html`<span key=${t.label} style=${`bottom: ${100 * t.p}%`}>${t.label}</span>`)}</div>
    <div class=${`wa-plot__frame${wide ? ' wide' : ''}`} role="group" aria-label=${label}>${children}</div>
    <${TicksX} scale=${xScale} />
    <p class="wa-plot__caption">${xName}</p>
  </div>`;

// Lines over a plot, in a box of 1000 x 1000 with y down.
export const Overlay = ({ children }) => html`<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${children}</svg>`;
export const Line = ({ d, cls, ...rest }) => html`<path d=${d} class=${cls} vector-effect="non-scaling-stroke" ...${rest}></path>`;
export const pathOf = (points, close) => `M${points.map((p) => `${(1000 * p[0]).toFixed(1)} ${(1000 - 1000 * p[1]).toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;
