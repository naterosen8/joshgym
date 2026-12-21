import * as C from '../calc.js';
import { uid } from '../store.js';
import { EXERCISES } from '../foods.js';
import { S, commit, change, today, U, r0, r1, val, wt, weights, nowKg, goals, review, eatenOn, weekCount, fmtDay, lastDays } from '../state.js';
import { $, $$, esc, icon, openDialog, field, numAttrs, buttons, options } from '../ui.js';
import { lineChart, barChart } from '../charts.js';

const loggedLifts = () => [...new Set(S.db.workouts.flatMap(w => w.ex.filter(x => x.kind === 'lift' && C.bestSet(x.sets)).map(x => x.name)))].sort();
const meter = p => `<div class="meter"><i style="width:${p * 100}%"></i></div>`;

function reviewCard() {
  const r = review(), P = S.db.profile, t = goals();
  const body = r.status === 'waiting' ? `<p class="lead">Learning how much you really burn</p>${meter(Math.min(1, r.days / C.CHECKIN_DAYS))}
      <p class="muted">${r.days} of ${C.CHECKIN_DAYS} full days of food logged in the last four weeks. ${r.weighed ? 'Your weigh-ins are enough.' : 'Weigh in at least 4 times over 10 days too.'}</p>`
    : r.status === 'unsure' ? `<p class="lead">Your log and your weight don’t match yet</p><p class="muted">They suggest about ${r0(r.burn)} kcal a day, which is far from the estimate. Usually some food went unlogged. Keep logging full days and this will settle.</p>`
    : `<p class="lead">You burn about ${r0(r.burn)} kcal a day</p><p class="muted">You averaged ${r0(r.avg)} kcal over ${r.days} logged days while your weight moved ${r.rate > 0 ? '+' : ''}${val(r.rate)} ${U()} a week. Your targets currently assume ${r0(t.tdee)}.</p>
      ${P.override ? '<p class="muted">You set your own targets, so this won’t change them.</p>' : Math.abs(r.burn - t.tdee) >= 50 ? `<button class="main" data-do="useburn" data-n="${r.burn}">Update my targets to ${r0(C.targets({ ...P, burn: r.burn }, nowKg(), today()).kcal)} kcal</button>` : '<p><b>Your targets are on the mark.</b></p>'}`;
  return `<section class="card feature"><h2>Check-in</h2>${body}</section>`;
}
function weekCard(t) {
  const days = lastDays(8).slice(0, 7).filter(k => S.db.log[k]?.length), n = days.length || 1;
  const avg = k => days.reduce((s, d) => s + eatenOn(d)[k], 0) / n;
  const hitP = days.filter(d => eatenOn(d).p >= t.p * 0.9).length, hitK = days.filter(d => Math.abs(eatenOn(d).kcal - t.kcal) <= t.kcal * 0.1).length;
  return `<section class="card"><h2>Food, last 14 days</h2><div class="chart" id="kchart"></div><p class="muted small">Dashed line: target of ${r0(t.kcal)} kcal</p>
    ${days.length ? `<div class="stats"><div><span class="num">${r0(avg('kcal'))}</span><p>kcal a day over the last 7</p></div><div><span class="num">${r0(avg('p'))} g</span><p>protein a day, target ${t.p} g</p></div><div><span class="num">${hitK}/${days.length}</span><p>days within 10% of calories</p></div><div><span class="num">${hitP}/${days.length}</span><p>days protein was reached</p></div></div>` : ''}</section>`;
}
function goalRow(g) {
  let start = 0, now, fmt = wt;
  if (g.kind === 'lift') now = Math.max(0, ...C.liftHistory(S.db.workouts, g.name).map(x => C.e1rm(x.set.kg, x.set.reps)));
  else { const k = Object.keys(g.entries).sort(); start = g.entries[k[0]]; now = g.entries[k.at(-1)]; fmt = v => `${r1(v)} ${g.unit}`; }
  const p = C.progress(start, now, g.target);
  return `<div class="goalrow"><div class="top"><b>${esc(g.name)}${p >= 1 ? ' <em>Reached</em>' : ''}</b><div class="row">${g.kind === 'measure' ? `<button class="small" data-do="measure" data-id="${esc(g.id)}">Update</button>` : ''}<button class="iconb quiet" data-do="delgoal" data-id="${esc(g.id)}" aria-label="Delete goal ${esc(g.name)}">${icon('x')}</button></div></div>
  ${meter(p)}<p class="muted small">${esc(fmt(now))} now, goal ${esc(fmt(g.target))}${g.kind === 'lift' ? ' (estimated one-rep max)' : `, started at ${esc(fmt(start))}`}</p></div>`;
}

export function view() {
  const P = S.db.profile, ws = weights(), kg = nowKg(), b = C.bmi(kg, P.heightCm), t = goals();
  const rate = C.weeklyRate(ws), when = C.projectGoal(kg, P.goalKg, rate, today());
  const pct = C.progress(ws[0].kg, kg, P.goalKg), pos = v => Math.max(0, Math.min(100, ((v - 15) / 25) * 100));
  const adult = C.ageOn(P.born, today()) >= 20, lifts = loggedLifts();
  if (!lifts.includes(S.lift)) S.lift = lifts[0] || '';
  return `<div class="page"><div class="top title"><h1>Progress</h1><button class="main" data-do="weigh">Log weight</button></div>
  <div class="cols"><div>
    <section class="card"><div class="top"><h2>Weight</h2><div class="seg" role="group" aria-label="Chart range">${[[30, '30 days'], [90, '90 days'], [0, 'All']].map(([n, l]) => `<button data-do="range" data-n="${n}" aria-pressed="${S.range === n}">${l}</button>`).join('')}</div></div>
      <div class="stats"><div><span class="num">${val(kg)}</span><p>${U()} now</p></div><div><span class="num">${val(P.goalKg)}</span><p>${U()} goal</p></div><div><span class="num">${rate == null ? '–' : (rate > 0 ? '+' : '') + val(rate)}</span><p>${rate == null ? 'weekly rate, after 4 weigh-ins over 10 days' : `${U()} a week lately`}</p></div></div>
      <div class="chart" id="wchart"></div><p class="muted small">Line: smoothed trend. Dots: each weigh-in.</p>
      ${meter(pct)}<p><b>${Math.round(pct * 100)}% of the way</b> <span class="muted">from ${wt(ws[0].kg)}${when ? `, on pace for ${C.parseDay(when).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}` : ''}</span></p>
      <details><summary>All weigh-ins</summary><ul class="list">${[...ws].reverse().map(w => `<li><span class="grow">${esc(fmtDay(w.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</span><b>${wt(w.kg)}</b>${ws.length > 1 ? `<button class="iconb quiet" data-do="delweight" data-id="${esc(w.date)}" aria-label="Delete weigh-in from ${esc(fmtDay(w.date))}">${icon('x')}</button>` : ''}</li>`).join('')}</ul></details></section>
    ${weekCard(t)}
    <section class="card"><h2>Strength</h2>${S.lift ? `<label class="pickone">Lift<select id="lift">${options(lifts, S.lift)}</select></label><div class="chart" id="lchart"></div><p class="muted small">Estimated one-rep max from your best set each session</p>
      <h3>Personal bests</h3><ul class="list">${lifts.map(n => { const h = C.liftHistory(S.db.workouts, n).reduce((m, x) => (C.e1rm(x.set.kg, x.set.reps) > C.e1rm(m.set.kg, m.set.reps) ? x : m)); return `<li><span class="grow"><b>${esc(n)}</b><br><span class="muted small">${esc(fmtDay(h.date))}</span></span><span class="num kc">${h.set.kg ? `${val(h.set.kg)} × ${h.set.reps}` : `${h.set.reps} reps`}</span></li>`; }).join('')}</ul>` : '<p class="muted">Finish a workout to see your strength over time.</p>'}</section>
  </div><div>
    ${reviewCard()}
    <section class="card"><h2>BMI</h2><p class="lead"><span class="num huge">${b.toFixed(1)}</span> ${adult ? C.bmiCategory(b) : ''}</p>
      ${adult ? `<div class="scale" aria-hidden="true"><span style="left:${pos(18.5)}%;width:${pos(25) - pos(18.5)}%"></span><i style="left:${pos(b)}%"></i>${[18.5, 25, 30].map(v => `<small style="left:${pos(v)}%">${v}</small>`).join('')}</div>
      <p class="muted small">The healthy range at your height is ${val(C.kgAtBmi(18.5, P.heightCm))} to ${val(C.kgAtBmi(24.9, P.heightCm))} ${U()}. BMI can’t tell muscle from fat, so weigh it against your lifts and measurements.</p>` : '<p class="muted small">Under 20, BMI is read from age and sex charts, so no category is shown.</p>'}</section>
    <section class="card"><div class="top"><h2>Goals</h2><button data-do="newgoal">Add goal</button></div>${S.db.goals.length ? S.db.goals.map(goalRow).join('') : '<p class="muted">Set a lift to hit or a measurement to reach, such as a bench press or your waist.</p>'}</section>
    <section class="card"><h2>Workouts a week</h2><div class="weeks">${[7, 6, 5, 4, 3, 2, 1, 0].map(n => { const from = C.addDays(C.weekStart(today()), -7 * n), c = weekCount(from), of = Math.max(P.perWeek, c, 1); return `<div><b class="num">${c}</b><i>${Array.from({ length: of }, (_, k) => `<u class="${k < c ? 'on' : ''}"></u>`).join('')}</i><small>${n ? C.parseDay(from).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) : 'Now'}</small></div>`; }).join('')}</div><p class="muted small">Goal: ${P.perWeek} a week. Weeks start on Monday.</p></section>
  </div></div></div>`;
}

export function drawCharts() {
  if (!$('#wchart')) return; // not on this view
  const from = S.range ? C.addDays(today(), -S.range) : '', u = kg => C.toDisplay(kg, U());
  const all = C.trend(weights()), cut = all.filter(w => w.date >= from), ws = cut.length ? cut : all.slice(-1);
  lineChart($('#wchart'), { pts: ws.map(w => ({ date: w.date, y: u(w.trend), dot: u(w.kg) })), goal: u(S.db.profile.goalKg), label: 'Weight over time', fmt: p => `${r1(p.dot)} ${U()}, trend ${r1(p.y)}` });
  barChart($('#kchart'), { days: lastDays(14).map(date => ({ date, v: eatenOn(date).kcal })), target: goals().kcal, label: 'Calories per day for 14 days' });
  if (!S.lift) return;
  const best = new Map();
  for (const h of C.liftHistory(S.db.workouts, S.lift)) { const v = C.e1rm(h.set.kg, h.set.reps); if (!(best.get(h.date)?.v >= v)) best.set(h.date, { v, set: h.set }); }
  lineChart($('#lchart'), { pts: [...best].map(([date, o]) => ({ date, y: u(o.v), set: o.set })), label: `${S.lift} strength over time`, fmt: p => `${r1(p.y)} ${U()} (${val(p.set.kg)}×${p.set.reps})` });
}

export const actions = {
  range: d => { S.range = +d.n; S.draw(); },
  useburn: d => change('Targets updated', () => { S.db.profile.burn = +d.n; }),
  weigh: () => openDialog(`<h2>Log weight</h2><div class="fields">${field('Date', 'date', `type="date" required max="${today()}" value="${today()}"`)}${field(`Weight (${U()})`, 'w', numAttrs('', val(20), val(500)) + ' autofocus')}</div>${buttons('Save')}`,
    d => { S.db.weights[d.date] = C.toKg(+d.w, U()); commit('Weight saved'); }),
  delweight: d => change('Weigh-in deleted', () => { delete S.db.weights[d.id]; }),
  newgoal: () => {
    openDialog(`<h2>New goal</h2><div class="fields"><label class="full">Type<select name="kind" id="f-kind"><option value="lift">Lift a weight</option><option value="measure">Reach a measurement</option></select></label>
      <label class="full lf">Lift<select name="lift" id="f-lift">${options([...new Set([...loggedLifts(), ...EXERCISES.lift])])}</select></label>
      ${field('What, e.g. waist', 'name', 'required maxlength="60"', 'mf')}${field('Unit, e.g. in', 'unit', 'required maxlength="12"', 'mf')}${field('Now', 'now', numAttrs(), 'mf')}
      ${field('Target', 'target', numAttrs('', 0.1))}</div><p class="muted small lf">Lift targets are in ${U()} and compare with your estimated one-rep max.</p>${buttons('Add goal')}`,
    d => {
      S.db.goals.push(d.kind === 'lift' ? { id: uid(), kind: 'lift', name: d.lift, target: C.toKg(+d.target, U()) }
        : { id: uid(), kind: 'measure', name: d.name.trim() || 'Measurement', unit: d.unit.trim(), target: +d.target, entries: { [today()]: +d.now } });
      commit('Goal added');
    });
    const show = () => { const L = $('#f-kind').value === 'lift'; $$('#dlg .lf, #dlg .mf').forEach(e => { const on = e.classList.contains('lf') === L; e.hidden = !on; const i = $('input,select', e); if (i) i.disabled = !on; }); };
    $('#f-kind').onchange = show; show();
  },
  measure: d => { const g = S.db.goals.find(x => x.id === d.id); openDialog(`<h2>${esc(g.name)}</h2><div class="fields">${field(`Now (${esc(g.unit)})`, 'v', numAttrs(), 'full')}</div>${buttons('Save')}`, f => { g.entries[today()] = +f.v; commit('Updated'); }); },
  delgoal: d => change('Goal deleted', () => { S.db.goals = S.db.goals.filter(g => g.id !== d.id); }),
};
