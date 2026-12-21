import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';
import { validate, empty } from '../js/store.js';
import { STARTER_FOODS } from '../js/foods.js';

const base = { units: 'lb', sex: 'male', born: '1996-06-15', heightCm: 180, activity: 'moderate', goal: 'maintain', goalKg: 80, paceKg: 0.5, perWeek: 4, override: null };
const today = '2026-12-21';
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('age turns over on the birthday', () => {
  assert.equal(c.ageOn('1996-06-15', '2026-06-14'), 29);
  assert.equal(c.ageOn('1996-06-15', '2026-06-15'), 30);
});
test('day arithmetic survives month ends and clock changes', () => {
  assert.equal(c.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(c.daysBetween('2026-03-01', '2026-04-01'), 31);
  assert.equal(c.weekStart('2026-12-21'), '2026-12-21');
  assert.equal(c.weekStart('2026-12-27'), '2026-12-21');
});
test('BMI and resting burn match hand calculations', () => {
  near(c.bmi(80, 180), 24.69);
  assert.equal(c.bmr(base, 80, 30), 1780); // 800 + 1125 - 150 + 5
  assert.equal(c.bmr({ ...base, sex: 'female' }, 80, 30), 1614);
});
test('maintenance and deficit targets', () => {
  assert.equal(c.targets(base, 80, today).kcal, 2760); // 1780 * 1.55 = 2759
  assert.equal(c.targets({ ...base, goal: 'lose' }, 80, today).kcal, 2210); // minus 550
});
test('macros add up to the calorie target', () => {
  for (const goal of Object.keys(c.GOALS)) for (const kg of [45, 80, 150]) {
    const t = c.targets({ ...base, goal }, kg, today);
    near(t.p * 4 + t.c * 4 + t.f * 9, t.kcal, 6);
  }
});
test('deficit is limited: pace cap, floor, minors, low BMI', () => {
  const small = { ...base, sex: 'female', heightCm: 155, activity: 'sedentary', goal: 'lose', paceKg: 1 };
  const t = c.targets(small, 50, today);
  assert.equal(t.kcal, 1200);
  assert.equal(t.notes.length, 2);
  const teen = c.targets({ ...base, goal: 'lose', born: '2011-01-01' }, 80, today);
  near(teen.kcal, teen.tdee, 5);
  const thin = c.targets({ ...base, goal: 'lose' }, 55, today);
  near(thin.kcal, thin.tdee, 5);
});
test('custom targets win', () => {
  const t = c.targets({ ...base, override: { kcal: 2000, p: 180, c: 180, f: 62 } }, 80, today);
  assert.equal(t.kcal, 2000);
  assert.equal(t.auto.kcal, 2760);
});
test('weight rate and projection', () => {
  const e = [0, 7, 14, 21].map(n => ({ date: c.addDays('2026-11-30', n), kg: 90 - n / 14 }));
  near(c.weeklyRate(e), -0.5);
  assert.equal(c.weeklyRate(e.slice(0, 3)), null);
  assert.equal(c.projectGoal(88.5, 87.5, -0.5, today), '2027-01-04');
  assert.equal(c.projectGoal(88.5, 92, -0.5, today), null);
});
test('trend smooths a spike', () => {
  const t = c.trend([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 82 }]);
  near(t[1].trend, 80.3);
});
test('progress works losing and gaining', () => {
  near(c.progress(90, 85, 80), 0.5);
  near(c.progress(60, 75, 80), 0.75);
  assert.equal(c.progress(90, 95, 80), 0);
});
test('lifts: only completed sets count', () => {
  const w = [{ date: '2026-12-01', ex: [{ kind: 'lift', name: 'Squat', sets: [{ kg: 100, reps: 5, done: true }, { kg: 200, reps: 5, done: false }] }] }];
  assert.equal(c.liftHistory(w, 'Squat')[0].set.kg, 100);
  assert.equal(c.volume(w[0]), 500);
  near(c.e1rm(100, 5), 116.67);
  assert.equal(c.e1rm(100, 1), 100);
});
test('units round-trip', () => near(c.toDisplay(c.toKg(185, 'lb'), 'lb'), 185, 1e-9));
test('starter foods: macros roughly explain the calories', () => {
  for (const f of STARTER_FOODS) {
    if (/Beer|Wine/.test(f.name)) continue; // alcohol has its own calories
    const k = f.p * 4 + f.c * 4 + f.f * 9;
    assert.ok(Math.abs(k - f.kcal) <= Math.max(12, f.kcal * 0.16), `${f.name}: ${k} vs ${f.kcal}`);
  }
});
test('backups are checked before import', () => {
  assert.ok(validate(empty()));
  assert.ok(validate({ ...empty(), profile: base, weights: { [today]: 80 } }));
  assert.equal(validate({ ...empty(), profile: base }), null);
  assert.equal(validate({ v: 2 }), null);
  assert.equal(validate({ ...empty(), weights: { [today]: '<img>' } }), null);
  assert.equal(validate({ ...empty(), log: { [today]: [{ name: 'x' }] } }), null);
});
