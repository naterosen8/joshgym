// Pure calculations. Everything is stored in kg and cm; units are only for display.

export const LB = 2.2046226218;
export const KCAL_PER_KG = 7700; // usual estimate for a kilogram of body weight

export const ACTIVITY = {
  sedentary: { label: 'Mostly sitting, little exercise', factor: 1.2 },
  light: { label: 'Light: 1–3 workouts a week', factor: 1.375 },
  moderate: { label: 'Moderate: 3–5 workouts a week', factor: 1.55 },
  high: { label: 'High: 6–7 hard workouts a week', factor: 1.725 },
  very: { label: 'Very high: physical job plus training', factor: 1.9 },
};

export const GOALS = {
  lose: { label: 'Lose fat', protein: 2.0 },
  recomp: { label: 'Recomp: lose fat and build muscle', protein: 2.0 },
  maintain: { label: 'Maintain', protein: 1.6 },
  gain: { label: 'Build muscle', protein: 1.8 },
};

export const toDisplay = (kg, units) => (units === 'lb' ? kg * LB : kg);
export const toKg = (v, units) => (units === 'lb' ? v / LB : v);

// ---- dates: always the local calendar day, as YYYY-MM-DD ----
export function dayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
export const weekStart = key => addDays(key, -((parseDay(key).getDay() + 6) % 7)); // Monday

export function ageOn(born, today) {
  const [y, m, d] = born.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

// ---- body ----
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export const kgAtBmi = (b, cm) => b * (cm / 100) ** 2;
export function bmiCategory(b) {
  if (b < 18.5) return 'Underweight';
  if (b < 25) return 'Healthy range';
  if (b < 30) return 'Overweight';
  return 'Obese range';
}

// Mifflin-St Jeor
export const bmr = ({ sex, heightCm }, kg, age) =>
  10 * kg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);

/** Daily targets, plus notes explaining any limit that was applied. */
export function targets(profile, kg, today) {
  const age = ageOn(profile.born, today);
  const rest = bmr(profile, kg, age);
  // A burn measured from your own log beats the formula.
  const tdee = profile.burn ?? rest * ACTIVITY[profile.activity].factor;
  const notes = [];
  let kcal = tdee;

  if (profile.goal === 'lose' || profile.goal === 'recomp') {
    if (age < 18) {
      notes.push('Under 18, this app does not set a calorie deficit. A doctor or dietitian can advise on weight loss.');
    } else if (bmi(kg, profile.heightCm) < 18.5) {
      notes.push('Your BMI is already under 18.5, so no calorie deficit is applied.');
    } else if (profile.goal === 'recomp') {
      kcal = tdee * 0.93;
    } else {
      const pace = Math.min(profile.paceKg, kg * 0.01);
      if (pace < profile.paceKg) notes.push('Your pace was capped at 1% of body weight a week.');
      kcal = tdee - (pace * KCAL_PER_KG) / 7;
    }
    const floor = Math.min(tdee, profile.sex === 'male' ? 1500 : 1200);
    if (kcal < floor) {
      kcal = floor;
      notes.push(`Calories were held at ${Math.round(floor / 10) * 10}, so progress may be slower than your chosen pace.`);
    }
  } else if (profile.goal === 'gain') {
    kcal = tdee + (Math.min(profile.paceKg, kg * 0.005) * KCAL_PER_KG) / 7;
    if (profile.paceKg > kg * 0.005) notes.push('Your pace was capped at 0.5% of body weight a week to limit fat gain.');
  }

  kcal = Math.round(kcal / 10) * 10;
  // At a higher BMI, protein is based on a lower reference weight so it stays realistic.
  const ref = Math.min(kg, kgAtBmi(27, profile.heightCm));
  const p = Math.round(Math.min(ref * GOALS[profile.goal].protein, (kcal * 0.4) / 4));
  const f = Math.round((kcal * 0.28) / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  const auto = { kcal, p, c, f };
  return { ...auto, ...(profile.override || {}), auto, tdee: Math.round(tdee), notes };
}

// ---- food ----
export const MACROS = ['kcal', 'p', 'c', 'f'];
export function sum(items) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const i of items) for (const k of MACROS) t[k] += i[k] * i.qty;
  return t;
}

// ---- weight ----
/** Entries [{date, kg}] in order -> the same with a smoothed trend, allowing for missed days. */
export function trend(entries) {
  let t = null, prev = null;
  return entries.map(e => {
    if (t === null) t = e.kg;
    else t += (e.kg - t) * (1 - 0.85 ** Math.max(1, daysBetween(prev, e.date)));
    prev = e.date;
    return { ...e, trend: t };
  });
}

/** Rate over the last 28 days in kg per week, or null without enough data. */
export function weeklyRate(entries) {
  if (!entries.length) return null;
  const last = entries.at(-1).date;
  const pts = entries.filter(e => daysBetween(e.date, last) <= 28).map(e => [daysBetween(e.date, last) * -1, e.kg]);
  if (pts.length < 4 || pts.at(-1)[0] - pts[0][0] < 10) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const num = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
  const den = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return (num / den) * 7;
}

/** Date the goal is reached at the current rate; null if heading away or over two years out. */
export function projectGoal(nowKg, goalKg, rate, today) {
  if (!rate || Math.sign(goalKg - nowKg) !== Math.sign(rate)) return null;
  const days = ((goalKg - nowKg) / rate) * 7;
  return days > 730 ? null : addDays(today, Math.ceil(days));
}

/** Share of the way from start to target, 0 to 1. Works in either direction. */
export function progress(start, now, target) {
  if (start === target) return now === target ? 1 : 0;
  return Math.max(0, Math.min(1, (now - start) / (target - start)));
}

/**
 * Works out real daily burn from what was eaten and how weight moved over the last 28 days.
 * Eating 2,000 a day while losing 0.5 kg a week means burning about 2,550.
 */
export const CHECKIN_DAYS = 14;
export function checkIn({ log, entries, profile, today }) {
  const kg = entries.at(-1).kg;
  const rest = bmr(profile, kg, ageOn(profile.born, today));
  const totals = [];
  for (let n = 1; n <= 28; n++) {
    const items = log[addDays(today, -n)];
    // Under half of resting burn is almost certainly a day that was only partly logged.
    if (items && sum(items).kcal >= rest * 0.5) totals.push(sum(items).kcal);
  }
  const rate = daysBetween(entries.at(-1).date, today) <= 7 ? weeklyRate(entries) : null;
  const days = totals.length;
  if (days < CHECKIN_DAYS || rate === null) return { status: 'waiting', days, weighed: rate !== null };
  const avg = totals.reduce((a, b) => a + b, 0) / days;
  const burn = Math.round((avg - (rate * KCAL_PER_KG) / 7) / 10) * 10;
  const formula = rest * ACTIVITY[profile.activity].factor;
  const ok = burn > formula * 0.7 && burn < formula * 1.35;
  return { status: ok ? 'ready' : 'unsure', days, avg, rate, burn };
}

// ---- lifting ----
/** Estimated one-rep max (Epley). */
export const e1rm = (kg, reps) => (reps < 1 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30));

const isDone = s => s.done && s.reps > 0;
export function bestSet(sets) {
  return sets.filter(isDone).reduce((b, s) => (!b || e1rm(s.kg, s.reps) > e1rm(b.kg, b.reps) ? s : b), null);
}
export function liftHistory(workouts, name) {
  return workouts
    .flatMap(w => w.ex.filter(x => x.kind === 'lift' && x.name === name).map(x => ({ date: w.date, set: bestSet(x.sets), sets: x.sets.filter(isDone) })))
    .filter(h => h.set)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export const volume = w =>
  w.ex.filter(x => x.kind === 'lift').flatMap(x => x.sets).filter(isDone).reduce((s, x) => s + x.kg * x.reps, 0);

export const PLATES = { lb: { bar: 45, sizes: [45, 35, 25, 10, 5, 2.5] }, kg: { bar: 20, sizes: [25, 20, 15, 10, 5, 2.5, 1.25] } };
/** Plates for each side of the bar, heaviest first; short = weight that can't be made. */
export function plateLoad(total, units, bar = PLATES[units].bar) {
  let left = Math.max(0, (total - bar) / 2);
  const side = [];
  for (const p of PLATES[units].sizes) while (left >= p - 1e-6) { side.push(p); left -= p; }
  return { side, short: +(left * 2).toFixed(2) };
}

/** The routine after the last one you did, in list order. */
export function nextRoutine(routines, workouts) {
  if (!routines.length) return null;
  const last = [...workouts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).findLast(w => routines.some(r => r.id === w.rid));
  return last ? routines[(routines.findIndex(r => r.id === last.rid) + 1) % routines.length] : routines[0];
}
