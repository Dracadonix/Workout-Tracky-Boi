import test from 'node:test';
import assert from 'node:assert/strict';
import { readWhen, parseOura, applyOura } from '../js/oura.js';
import { cleanState, sleepMinutes, dayValue } from '../js/model.js';

const TODAY = '2026-12-30';

test('dates are read in the iPhone and ISO styles', () => {
  const at = (s) => { const w = readWhen(s); return w && `${w.key} ${w.time}`; };
  assert.equal(at('2026-12-29T22:41:00-08:00'), '2026-12-29 22:41');
  assert.equal(at('Dec 29, 2026 at 10:41\u202fPM'), '2026-12-29 22:41');
  assert.equal(at('December 29, 2026 at 12:05 AM'), '2026-12-29 00:05');
  assert.equal(at('12/29/26, 6:05 AM'), '2026-12-29 06:05');
  assert.equal(readWhen('Dec 29, 2026').timed, false);
  assert.equal(at('Feb 31, 2026 at 1:00 PM'), null);
  assert.equal(at('hello'), null);
});

const NIGHT = `Steps | Dec 29, 2026 | 8,412
Steps | Dec 30, 2026 | 1200 count
Sleep | Dec 29, 2026 at 10:30 PM | Dec 30, 2026 at 6:15 AM | In Bed
Sleep | Dec 29, 2026 at 10:45 PM | Dec 30, 2026 at 1:00 AM | Core
Sleep | Dec 30, 2026 at 1:00 AM | Dec 30, 2026 at 1:20 AM | Awake
Sleep | Dec 30, 2026 at 1:20 AM | Dec 30, 2026 at 6:00 AM | Asleep (REM)
Sleep | Dec 30, 2026 at 1:20 AM | Dec 30, 2026 at 2:00 AM | Deep
Sleep | Dec 30, 2026 at 2:00 PM | Dec 30, 2026 at 3:10 PM | Core`;

test('a night counts time asleep once, lands on the morning, and beats a nap', () => {
  const r = parseOura(NIGHT);
  assert.deepEqual(r.steps, { '2026-12-29': 8412, '2026-12-30': 1200 });
  assert.deepEqual(r.sleep, { '2026-12-30': { bed: '22:45', wake: '06:00', asleep: 415 } });
});

test('importing keeps what she typed, and running it again changes nothing', () => {
  const s = cleanState({ days: { '2026-12-30': { sleep: { bed: '22:00', wake: '06:00', quality: 4 } }, '2026-12-29': { steps: 9000 } } });
  assert.deepEqual(applyOura(s, parseOura(NIGHT), TODAY), { nights: 0, days: 1 });
  assert.equal(s.days['2026-12-30'].sleep.quality, 4);
  assert.equal(s.days['2026-12-29'].steps, 9000);
  assert.deepEqual(applyOura(s, parseOura(NIGHT), TODAY), { nights: 0, days: 0 });
  assert.deepEqual(applyOura(s, parseOura('Steps | 2027-05-01 | 500'), TODAY), { nights: 0, days: 0 });
});

test('time asleep is saved and used', () => {
  const s = cleanState({});
  applyOura(s, parseOura(NIGHT), TODAY);
  const saved = cleanState(s);
  assert.equal(sleepMinutes(saved.days[TODAY].sleep), 415);
  assert.equal(dayValue(saved, TODAY, 'steps'), 1200);
});

test('other text finds nothing', () => {
  assert.deepEqual(parseOura('My shopping list\nSleep | a | b | Core\nSteps | x'), { sleep: {}, steps: {} });
});
