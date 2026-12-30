// Small SVG charts: columns for daily amounts, lines for measurements.
// Built with DOM calls, never HTML strings.
import { parseKey } from './model.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, content) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (content !== undefined) el.textContent = content;
  return el;
};
export const shortDate = (key) => parseKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function ticks(lo, hi) {
  const span = hi - lo || 1;
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; ; v += step) {
    out.push(Number(v.toFixed(6)));
    if (v >= hi - 1e-9) return out;
  }
}

/**
 * def: { type: 'bar'|'line', keys, series: [{ name, values }], goal?, goalLabel?, format, range?, tickFormat? }
 */
export function drawChart(host, readout, def) {
  const width = Math.max(240, host.clientWidth);
  const height = 190;
  const all = def.series.flatMap((s) => s.values).filter((v) => v !== null);
  let lo = def.type === 'bar' ? 0 : Math.min(...all);
  let hi = Math.max(...all, def.goal || 0);
  if (def.range) [lo, hi] = def.range;
  if (def.type === 'line' && !def.range && hi - lo < 4) { lo -= 2; hi += 2; }
  const marks = def.range ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : ticks(lo, hi);
  lo = marks[0]; hi = marks.at(-1);

  const tickText = (v) => (def.tickFormat ? def.tickFormat(v) : v.toLocaleString('en-US'));
  const left = Math.max(...marks.map((v) => tickText(v).length)) * 7.6 + 10;
  const right = 8, top = 26, bottom = 26;
  const band = (width - left - right) / def.keys.length;
  const x = (i) => left + band * (i + 0.5);
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);

  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, tabindex: 0, role: 'img', 'aria-label': `${def.title}. Use the left and right arrow keys to read each day.` });
  for (const v of marks) {
    root.append(svg('line', { class: 'grid', x1: left, x2: width - right, y1: y(v), y2: y(v) }));
    root.append(svg('text', { x: left - 8, y: y(v) + 5, 'text-anchor': 'end' }, tickText(v)));
  }
  const n = def.keys.length;
  const labelled = n <= 7 ? def.keys.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];
  for (const i of labelled) {
    const anchor = n <= 7 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    const label = n <= 7 ? parseKey(def.keys[i]).toLocaleDateString('en-US', { weekday: 'short' }) : shortDate(def.keys[i]);
    const at = anchor === 'start' ? left : anchor === 'end' ? width - right : x(i);
    root.append(svg('text', { x: at, y: height - 6, 'text-anchor': anchor }, label));
  }

  const bars = [];
  if (def.type === 'bar') {
    const w = Math.max(1.5, Math.min(24, band - 2));
    def.series[0].values.forEach((v, i) => {
      if (!v) return;
      const h = y(lo) - y(v), r = Math.min(4, w / 2, h), x0 = x(i) - w / 2, y0 = y(v);
      bars[i] = svg('path', { class: 'bar s1', d: `M${x0},${y0 + h}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + w - r}Q${x0 + w},${y0} ${x0 + w},${y0 + r}V${y0 + h}Z` });
      root.append(bars[i]);
    });
  }
  if (def.goal) {
    root.append(svg('line', { class: 'goal', x1: left, x2: width - right, y1: y(def.goal), y2: y(def.goal) }));
    root.append(svg('text', { x: width - right, y: 12, 'text-anchor': 'end' }, `- - ${def.goalLabel}`));
  }
  if (def.type === 'line') {
    def.series.forEach((s, si) => {
      const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
      root.append(svg('path', { class: `line s${si + 1}`, d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('') }));
      const shown = pts.length <= 31 ? pts : [pts.at(-1)];
      for (const p of shown) root.append(svg('circle', { class: `dot s${si + 1}`, cx: p[0], cy: p[1], r: band < 9 ? 4 : 5 }));
    });
  }

  const cross = svg('line', { class: 'cross', y1: top, y2: height - bottom, visibility: 'hidden' });
  root.append(cross);
  const filled = def.keys.map((_, i) => i).filter((i) => def.series.some((s) => s.values[i] !== null));
  let current = null;
  const show = (i) => {
    bars[current]?.classList.remove('on');
    current = i;
    bars[i]?.classList.add('on');
    if (def.type === 'line') { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); }
    const strong = document.createElement('strong');
    strong.textContent = def.series.length === 2
      ? def.series.map((s) => def.format(s.values[i])).join('/')
      : def.format(def.series[0].values[i]);
    readout.replaceChildren(strong, ` on ${parseKey(def.keys[i]).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`);
  };
  const point = (e) => {
    const box = root.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * width;
    show(filled.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)));
  };
  root.addEventListener('pointermove', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = current === null ? (step > 0 ? -1 : filled.length) : filled.indexOf(current);
    show(filled[Math.max(0, Math.min(filled.length - 1, at + step))]);
  });
  host.replaceChildren(root);
}
