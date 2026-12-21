// Shared state, saving, and small readers used by every view.
import * as C from './calc.js';
import * as store from './store.js';
import { toast } from './ui.js';

export const S = { db: store.load(), day: C.dayKey(), lift: '', range: 90, draw() {} };

/** Save and redraw. */
export function commit(msg, { undo = null, draw = true } = {}) {
  const ok = store.save(S.db);
  if (draw) S.draw();
  if (!ok) toast('This browser would not save that. Free up space or leave private browsing.');
  else if (msg) toast(msg, undo);
}
/** Change the data, save, and offer an undo. Returns the undo function. */
export function change(msg, fn) {
  const before = JSON.stringify(S.db);
  fn();
  const undo = () => { S.db = JSON.parse(before); commit(); };
  commit(msg, { undo });
  return undo;
}

export const today = () => C.dayKey();
export const U = () => S.db.profile.units;
export const r0 = n => Math.round(n).toLocaleString();
export const r1 = n => String(+(+n).toFixed(1));
export const val = kg => r1(C.toDisplay(kg, U()));
export const wt = kg => `${val(kg)} ${U()}`;
export const weights = () => Object.keys(S.db.weights).sort().map(date => ({ date, kg: S.db.weights[date] }));
export const nowKg = () => weights().at(-1).kg;
export const goals = () => C.targets(S.db.profile, nowKg(), today());
export const review = () => C.checkIn({ log: S.db.log, entries: weights(), profile: S.db.profile, today: today() });
export const eatenOn = k => C.sum(S.db.log[k] || []);
export const macroText = t => `${r0(t.kcal)} kcal, ${r0(t.p)}p ${r0(t.c)}c ${r0(t.f)}f`;
export const weekCount = (from = C.weekStart(today())) => S.db.workouts.filter(w => w.date >= from && w.date < C.addDays(from, 7)).length;
export const fmtDay = (k, o = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  k === today() ? 'Today' : k === C.addDays(today(), -1) ? 'Yesterday' : k === C.addDays(today(), 1) ? 'Tomorrow' : C.parseDay(k).toLocaleDateString(undefined, o);
export const lastDays = n => Array.from({ length: n }, (_, i) => C.addDays(today(), i - n + 1));

const MI = 1.609344;
export const distUnit = () => (U() === 'lb' ? 'mi' : 'km');
export const distOut = km => +(U() === 'lb' ? km / MI : km).toFixed(2);
export const distIn = v => (U() === 'lb' ? v * MI : v);
export const describe = x => x.kind === 'cardio' ? `${r1(x.min)} min${x.km ? `, ${distOut(x.km)} ${distUnit()}` : ''}`
  : x.sets.filter(s => s.done && s.reps).map(s => `${s.kg ? val(s.kg) : 'BW'}×${s.reps}`).join(', ');
