// Data lives in this browser. All reads and writes go through this file, so a
// synced database can replace it later without touching the rest of the app.
import { STARTER_ROUTINES } from './foods.js';
import { ACTIVITY, GOALS } from './calc.js';

const KEY = 'joshgym.v1';
export const empty = () => ({
  v: 1, profile: null, foods: [], meals: [], log: {}, weights: {},
  workouts: [], active: null, backupAt: null, routines: structuredClone(STARTER_ROUTINES), goals: [],
});

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (x, min = 0, max = 1e6) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const str = x => typeof x === 'string';
const list = (x, ok) => Array.isArray(x) && x.every(ok);
const map = (x, ok) => x && typeof x === 'object' && !Array.isArray(x) && Object.entries(x).every(([k, v]) => DAY.test(k) && ok(v));
const macros = o => ['kcal', 'p', 'c', 'f'].every(k => num(o[k]));
const food = f => f && str(f.name) && str(f.serving) && macros(f);
const item = i => food(i) && num(i.qty);
const exercise = x => x && str(x.name) && (x.kind === 'cardio' ? num(x.min) && num(x.km)
  : x.kind === 'lift' && list(x.sets, s => s && num(s.kg) && num(s.reps)));
const workout = w => w && str(w.id) && str(w.name) && DAY.test(w.date) && list(w.ex, exercise);
const profile = p => p && ['lb', 'kg'].includes(p.units) && ['male', 'female'].includes(p.sex) && DAY.test(p.born)
  && num(p.heightCm, 50, 280) && num(p.goalKg, 20, 500) && num(p.paceKg, 0, 2) && num(p.perWeek, 0, 14)
  && Object.hasOwn(ACTIVITY, p.activity) && Object.hasOwn(GOALS, p.goal) && (p.override == null || macros(p.override))
  && (p.burn == null || num(p.burn, 500, 9000)) && (p.rest == null || num(p.rest, 0, 900));

/** Checks a backup before it replaces anything. Returns clean data, or null. */
export function validate(raw) {
  if (!raw || raw.v !== 1) return null;
  const d = { ...empty(), ...raw };
  const ok = (d.profile === null || profile(d.profile))
    && list(d.foods, f => food(f) && str(f.id) && num(f.g))
    && list(d.meals, m => m && str(m.id) && str(m.name) && list(m.items, item))
    && map(d.log, v => list(v, i => item(i) && str(i.id) && str(i.meal)))
    && map(d.weights, v => num(v, 20, 500))
    && (d.backupAt === null || DAY.test(d.backupAt)) && list(d.workouts, workout) && (d.active === null || workout(d.active))
    && list(d.routines, r => r && str(r.id) && str(r.name) && list(r.ex, str))
    && list(d.goals, g => g && str(g.id) && str(g.name) && num(g.target)
      && (g.kind === 'lift' || (g.kind === 'measure' && str(g.unit) && map(g.entries, v => num(v)))));
  if (!ok || (d.profile && !Object.keys(d.weights).length)) return null;
  return d;
}

export function load() {
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  if (!text) return empty();
  try {
    const d = validate(JSON.parse(text));
    if (d) return d;
  } catch { /* fall through */ }
  // Never overwrite data we can't read: keep a copy.
  try { localStorage.setItem(KEY + '.unreadable', text); } catch { /* full */ }
  return empty();
}

/** Returns false if the browser refused to save. */
export function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}

export const onOtherTab = fn => addEventListener('storage', e => e.key === KEY && fn());
