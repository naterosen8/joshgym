import { daysBetween, parseDay } from './calc.js';

const short = k => parseDay(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function ticks(lo, hi) {
  const raw = (hi - lo) / 3 || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

function attachTip(el, xs, text) {
  const tip = el.querySelector('.tip'), cross = el.querySelector('.cross');
  const hide = () => { tip.hidden = true; cross.style.opacity = 0; };
  el.onpointerleave = hide;
  el.onpointermove = el.onpointerdown = e => {
    const x = e.clientX - el.getBoundingClientRect().left;
    let i = 0;
    xs.forEach((v, j) => { if (Math.abs(v - x) < Math.abs(xs[i] - x)) i = j; });
    tip.hidden = false;
    tip.textContent = text(i);
    tip.style.left = Math.max(0, Math.min(el.clientWidth - tip.offsetWidth, xs[i] - tip.offsetWidth / 2)) + 'px';
    cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]);
    cross.style.opacity = 1;
  };
}

const shell = (el, W, H, label, body) => {
  el.innerHTML = `<svg width="${W}" height="${H}" role="img">${body}<line class="cross" y1="10" y2="${H - 26}"/></svg><div class="tip" hidden></div>`;
  el.querySelector('svg').setAttribute('aria-label', label);
};

/** pts: [{date, y, dot?}] — line follows y; dots show the raw reading. */
export function lineChart(el, { pts, goal, fmt, label }) {
  const W = el.clientWidth, H = 230, L = 44, R = 14, T = 14, B = 26;
  if (!W || !pts.length) return;
  const vals = pts.flatMap(p => [p.y, p.dot ?? p.y]).concat(goal ?? []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.1 || hi * 0.03 || 1;
  lo -= pad; hi += pad;
  const first = pts[0].date, span = daysBetween(first, pts.at(-1).date);
  const x = d => (span ? L + (daysBetween(first, d) / span) * (W - L - R) : (W + L - R) / 2);
  const y = v => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const xs = pts.map(p => x(p.date));
  let s = ticks(lo, hi).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`).join('');
  if (goal != null) s += `<line class="goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/><text class="strong" x="${W - R}" y="${y(goal) - 6}" text-anchor="end">Goal</text>`;
  if (pts.length > 1) s += `<path class="line" d="M${pts.map((p, i) => `${xs[i]},${y(p.y)}`).join('L')}"/>`;
  s += pts.map((p, i) => `<circle class="${p.dot == null ? 'mark' : 'raw'}" cx="${xs[i]}" cy="${y(p.dot ?? p.y)}" r="4"/>`).join('');
  s += span ? `<text x="${L}" y="${H - 6}">${short(first)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${short(pts.at(-1).date)}</text>`
    : `<text x="${xs[0]}" y="${H - 6}" text-anchor="middle">${short(first)}</text>`;
  shell(el, W, H, label, s);
  attachTip(el, xs, i => `${short(pts[i].date)}: ${fmt(pts[i])}`);
}

/** days: [{date, v}] with 0 for days with nothing logged. */
export function barChart(el, { days, target, label }) {
  const W = el.clientWidth, H = 200, L = 44, R = 8, T = 20, B = 26;
  if (!W) return;
  const hi = Math.max(target, ...days.map(d => d.v)) * 1.08;
  const y = v => T + (1 - v / hi) * (H - T - B);
  const step = (W - L - R) / days.length, w = Math.min(24, step - 2);
  const xs = days.map((_, i) => L + step * (i + 0.5));
  let s = ticks(0, hi).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  s += days.map((d, i) => {
    if (!d.v) return '';
    const h = y(0) - y(d.v), r = Math.min(4, h);
    return `<path class="bar" d="M${xs[i] - w / 2},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z"/>`;
  }).join('');
  s += `<line class="goal" x1="${L}" x2="${W - R}" y1="${y(target)}" y2="${y(target)}"/>`;
  s += `<text x="${xs[0]}" y="${H - 6}" text-anchor="middle">${short(days[0].date)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">Today</text>`;
  shell(el, W, H, label, s);
  attachTip(el, xs, i => `${short(days[i].date)}: ${days[i].v ? Math.round(days[i].v) + ' kcal' : 'nothing logged'}`);
}
