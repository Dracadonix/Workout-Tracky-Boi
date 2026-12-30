import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/model.js';

const withDays = (days, extra = {}) => m.cleanState({ days, ...extra });

test('sleep crosses midnight, and handles going to bed after it', () => {
  assert.equal(m.sleepMinutes({ bed: '22:30', wake: '06:15' }), 465);
  assert.equal(m.sleepMinutes({ bed: '00:30', wake: '07:00' }), 390);
  assert.equal(m.sleepMinutes({ bed: '22:00', wake: '22:00' }), null);
  assert.equal(m.sleepMinutes({ bed: '25:00', wake: '06:00' }), null);
});

test('dates step correctly over daylight saving, leap days and new year', () => {
  assert.equal(m.addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(m.addDays('2026-10-31', 2), '2026-11-02');
  assert.equal(m.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(m.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(m.isDateKey('2026-02-30'), false);
});

test('weeks run Monday to Sunday', () => {
  const week = m.weekOf('2027-01-03'); // a Sunday
  assert.equal(week[0], '2026-12-28');
  assert.equal(week[6], '2027-01-03');
});

test('weekly progress adds minutes and counts strength days once per day', () => {
  const s = withDays({
    '2026-12-28': { exercise: [{ kind: 'Walk', minutes: 30 }, { kind: 'Strength', minutes: 10 }, { kind: 'Strength', minutes: 5 }] },
    '2026-12-30': { exercise: [{ kind: 'Strength', minutes: 20 }] },
    '2026-12-27': { exercise: [{ kind: 'Walk', minutes: 99 }] },
  });
  assert.deepEqual(m.weekProgress(s, '2026-12-30'), { miles: 0, minutes: 65, strengthDays: 2 });
});

test('blood pressure is rejected when impossible, and flagged only above 180/120', () => {
  assert.equal(m.cleanBp({ sys: 80, dia: 120 }), null);
  assert.equal(m.cleanBp({ sys: 120, dia: '' }), null);
  assert.equal(m.isVeryHigh({ sys: 180, dia: 120 }), false);
  assert.equal(m.isVeryHigh({ sys: 181, dia: 80 }), true);
  assert.equal(m.isVeryHigh({ sys: 150, dia: 121 }), true);
});

test('averages skip days with nothing logged instead of counting zero', () => {
  const s = withDays({ '2026-12-29': { steps: 4000 }, '2026-12-30': { steps: 6000 } });
  const r = m.summarize(s, m.lastDays('2026-12-30', 7));
  assert.equal(r.avg.steps, 5000);
  assert.equal(r.count.steps, 2);
  assert.equal(r.avg.sleep, null);
});

test('medicine history only counts the days a medicine was on the list', () => {
  const s = withDays(
    { '2026-12-29': { meds: ['a'] }, '2026-12-30': { meds: ['a', 'b'] } },
    { meds: [{ id: 'a', name: 'A', from: '2026-12-29' }, { id: 'b', name: 'B', from: '2026-12-01', until: '2026-12-30' }] },
  );
  const r = m.summarize(s, m.lastDays('2026-12-30', 3));
  assert.deepEqual(r.meds, [{ name: 'A', due: 2, taken: 2 }, { name: 'B', due: 2, taken: 0 }]);
});

test('backups survive a round trip, and other files are refused', () => {
  const s = withDays({ '2026-12-30': { water: 3, note: 'hi', meals: [{ type: 'Lunch', what: 'Soup' }] } }, { name: 'M' });
  assert.deepEqual(m.readBackup(JSON.stringify({ app: 'daybook', data: s })), s);
  assert.equal(m.readBackup('nope'), null);
  assert.equal(m.readBackup('{"days":{}}'), null);
  assert.equal(m.readBackup('null'), null);
});

test('cleaning drops junk values from a damaged or hostile file', () => {
  const s = withDays({
    '2026-12-30': { water: '<img>', steps: -4, mood: 9, meds: ['"><x'], exercise: [{ kind: 'Hack', minutes: 5 }, null], bp: 'x' },
    junk: { water: 2 },
  });
  assert.deepEqual(s.days, {});
});

test('recent meals are newest first, without repeats', () => {
  const s = withDays({
    '2026-12-28': { meals: [{ type: 'Lunch', what: 'Soup' }, { type: 'Lunch', what: 'Salad' }] },
    '2026-12-29': { meals: [{ type: 'Lunch', what: 'Soup' }, { type: 'Dinner', what: 'Fish' }] },
  });
  assert.deepEqual(m.recentMeals(s, 'Lunch'), ['Soup', 'Salad']);
});

test('foods to avoid match other names, plurals and seeds or oil, without false alarms', () => {
  assert.deepEqual(m.avoidMatches(['Sesame seeds'], 'Chicken with sesame oil'), ['Sesame seeds']);
  assert.deepEqual(m.avoidMatches(['sesame'], 'Hummus & carrots'), ['sesame']);
  assert.deepEqual(m.avoidMatches(['tree nuts'], 'Almonds'), ['tree nuts']);
  assert.deepEqual(m.avoidMatches(['nuts'], 'Butternut squash, coconut'), []);
  assert.deepEqual(m.avoidMatches(['dairy'], 'grilled cheese'), ['dairy']);
  assert.deepEqual(m.avoidMatches(['Mushrooms'], 'mushroom soup'), ['Mushrooms']);
  assert.deepEqual(m.avoidMatches([], 'Tahini'), []);
});

test('habits learn usual times across midnight, and usual exercise', () => {
  const days = {};
  for (const [i, bed] of ['23:50', '00:10', '23:55', '00:05', '00:00'].entries()) {
    days[m.addDays('2026-12-30', -i)] = { sleep: { bed, wake: '06:30' }, exercise: [{ kind: 'Swim', minutes: 25 }] };
  }
  const h = m.habits(withDays(days), '2026-12-30');
  assert.equal(h.bed, '00:00');
  assert.equal(h.wake, '06:30');
  assert.equal(h.kinds[0], 'Swim');
  assert.equal(h.minutes.Swim, 25);
  assert.equal(m.habits(m.emptyState(), '2026-12-30').bed, '22:30');
});

test('insights need enough days and a clear difference', () => {
  const build = (n) => {
    const days = {};
    for (let i = 0; i < n; i++) days[m.addDays('2026-12-30', -i)] = i % 2 ? { mood: 4, exercise: [{ kind: 'Walk', minutes: 20 }] } : { mood: 3 };
    return m.insights(withDays(days), '2026-12-30');
  };
  assert.ok(build(12).includes('Your mood tends to be better on days you exercise.'));
  assert.deepEqual(build(6), []);
});

test('step goals follow what she really walks', () => {
  const at = (steps) => m.suggestSteps(withDays(Object.fromEntries(m.lastDays('2026-12-29', 10).map((k) => [k, { steps }])), { goals: { steps: 7000 } }), '2026-12-30');
  assert.equal(at(3000), 3500);
  assert.equal(at(8000), 8750);
  assert.equal(at(6500), null);
});

test('check-ins come once a week and move the goal gently', () => {
  const s = withDays({ '2026-12-23': { water: 1 } });
  assert.equal(m.checkinDue(s, '2026-12-29'), false);
  assert.equal(m.checkinDue(s, '2026-12-30'), true);
  s.checkins.push({ date: '2026-12-30' });
  assert.equal(m.checkinDue(s, '2027-01-05'), false);
  assert.equal(m.goalAfterCheckin(150, 'more'), 165);
  assert.equal(m.goalAfterCheckin(150, 'hurt'), 135);
  assert.equal(m.goalAfterCheckin(150, 'right'), 150);
  assert.equal(m.goalAfterCheckin(20, 'hard'), 20);
  assert.equal(m.goalAfterCheckin(600, 'more'), 600);
});

test('plan links must be Google Docs', () => {
  assert.equal(m.isPlanLink('https://docs.google.com/document/d/abc_1-2/edit?tab=t.0'), true);
  assert.equal(m.isPlanLink('javascript:alert(1)'), false);
  assert.equal(m.isPlanLink('https://docs.google.com.evil.test/document/d/a'), false);
});

test('a named walk can be logged again, newest version first', () => {
  const s = withDays({
    '2026-12-28': { exercise: [{ kind: 'Walk', minutes: 60, miles: 3.5, note: 'Big loop' }, { kind: 'Walk', minutes: 10 }] },
    '2026-12-30': { exercise: [{ kind: 'Walk', minutes: 55, miles: 3.5, note: 'big loop' }] },
  });
  assert.equal(m.favorites(s).length, 1);
  assert.equal(m.favorites(s)[0].minutes, 55);
  assert.equal(m.weekProgress(s, '2026-12-30').miles, 7);
});

const weighIns = (perWeek) => Object.fromEntries([0, 7, 14, 21].map((i) => [m.addDays('2026-12-30', -i), { weight: 180 - (perWeek * i) / 7 }]));

test('weight trend is pounds a week, and waits for enough weigh-ins', () => {
  assert.equal(m.weightTrend(withDays(weighIns(-1)), '2026-12-30'), -1);
  assert.equal(m.weightTrend(withDays(weighIns(0.5)), '2026-12-30'), 0.5);
  assert.equal(m.weightTrend(withDays({ '2026-12-30': { weight: 180 }, '2026-12-01': { weight: 190 } }), '2026-12-30'), null);
});

test('calorie plan shares the weekly gap between exercise and food', () => {
  const day = { weight: 200, exercise: [{ kind: 'Walk', minutes: 60, miles: 4 }] };
  const plan = m.caloriePlan(withDays({ '2026-12-30': day }, { pace: 1 }), '2026-12-30');
  assert.deepEqual(plan, { goal: 3500, burned: 290, food: 460 });
  assert.equal(m.caloriePlan(withDays({ '2026-12-30': day }), '2026-12-30'), null);
  assert.equal(m.caloriePlan(withDays({}, { pace: 1 }), '2026-12-30'), null);
  assert.equal(withDays({}, { pace: 5 }).pace, 0);
});

test('strength moves are cleaned, remembered, and flagged when ready for more', () => {
  const s = withDays({
    '2026-12-28': { exercise: [{ kind: 'Strength', minutes: 30, lifts: [{ name: 'Row', lb: 40, sets: 3, reps: 12 }, { name: 'Bad', sets: 0, reps: 1 }] }] },
    '2026-12-21': { exercise: [{ kind: 'Strength', minutes: 30, lifts: [{ name: 'row', lb: 35, sets: 3, reps: 10 }, { name: 'Plank', sets: 2, reps: 1 }] }] },
    '2026-12-20': { exercise: [{ kind: 'Walk', minutes: 30, lifts: [{ name: 'Row', sets: 1, reps: 1 }] }] },
  });
  assert.deepEqual(m.lastLifts(s).map(m.liftText), ['Row 3 × 12 at 40 lb', 'Plank 2 × 1']);
  assert.equal(m.readyForMore(m.lastLifts(s)[0]), true);
  assert.deepEqual(s.days['2026-12-20'].exercise[0].lifts, []);
});

test('a steps goal she chose is never lowered for her', () => {
  const days = Object.fromEntries(m.lastDays('2026-12-29', 10).map((k) => [k, { steps: 3000 }]));
  assert.equal(m.suggestSteps(withDays(days, { stepsChosen: true }), '2026-12-30'), null);
});
