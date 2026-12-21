import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';
import { validate, empty } from '../js/store.js';
import { toFood } from '../js/lookup.js';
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

const logOf = (kcal, days) => Object.fromEntries(Array.from({ length: days }, (_, n) => [c.addDays(today, -n - 1), [{ kcal, p: 0, c: 0, f: 0, qty: 1 }]]));
const losing = [0, 7, 14, 21, 28].map(n => ({ date: c.addDays(today, n - 28), kg: 82 - n / 14 }));
test('check-in finds real burn from intake and weight change', () => {
  const r = c.checkIn({ log: logOf(2000, 20), entries: losing, profile: base, today });
  assert.equal(r.status, 'ready');
  assert.equal(r.burn, 2550); // 2000 + 0.5 * 7700 / 7
  assert.equal(c.targets({ ...base, burn: r.burn }, 80, today).kcal, 2550);
});
test('check-in waits for enough data and distrusts odd results', () => {
  assert.equal(c.checkIn({ log: logOf(2000, 13), entries: losing, profile: base, today }).status, 'waiting');
  assert.equal(c.checkIn({ log: logOf(300, 28), entries: losing, profile: base, today }).days, 0);
  assert.equal(c.checkIn({ log: logOf(2000, 20), entries: losing.slice(0, 4).map(e => ({ ...e, date: c.addDays(e.date, -7) })), profile: base, today }).weighed, false);
  assert.equal(c.checkIn({ log: logOf(1000, 28), entries: losing, profile: base, today }).status, 'unsure');
});
test('plates per side', () => {
  assert.deepEqual(c.plateLoad(225, 'lb'), { side: [45, 45], short: 0 });
  assert.deepEqual(c.plateLoad(187, 'lb'), { side: [45, 25], short: 2 });
  assert.deepEqual(c.plateLoad(102.5, 'kg'), { side: [25, 15, 1.25], short: 0 });
  assert.deepEqual(c.plateLoad(30, 'lb'), { side: [], short: 0 });
});
test('next routine follows the last one done', () => {
  const r = [{ id: 'a' }, { id: 'b' }];
  assert.equal(c.nextRoutine(r, []).id, 'a');
  assert.equal(c.nextRoutine(r, [{ date: '2026-12-02', rid: 'b' }, { date: '2026-12-01', rid: 'a' }]).id, 'a');
  assert.equal(c.nextRoutine([], []), null);
});
test('packaged foods convert from per 100 g to per serving', () => {
  const n = { 'energy-kcal_100g': 200, proteins_100g: 10, carbohydrates_100g: 20, fat_100g: 8 };
  assert.deepEqual(toFood({ code: '1', product_name: 'Bar', brands: 'acme,x', serving_size: '1 bar (50 g)', serving_quantity: 50, nutriments: n }),
    { id: 'off1', name: 'Bar, Acme', serving: '1 bar (50 g)', g: 50, kcal: 100, p: 5, c: 10, f: 4 });
  assert.equal(toFood({ code: '1', product_name: 'Bar', nutriments: n }).serving, '100 g');
  assert.equal(toFood({ code: '1', product_name: 'Bar', nutriments: { ...n, fat_100g: undefined } }), null);
  assert.equal(toFood(undefined), null);
});
