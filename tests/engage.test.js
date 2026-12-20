import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mondayOf, sundayOf, planDateFor, phaseFor, walkMinutes } from '../js/plan.js';
import { lastActivity, daysQuiet, phaseReady, suggestCheckin, liftSeries, liftsMovingUp, measureChanges, countdown } from '../js/engage.js';

test('week boundaries are Monday to Sunday', () => {
  assert.equal(mondayOf('2027-01-06'), '2027-01-04'); // Wed
  assert.equal(mondayOf('2027-01-10'), '2027-01-04'); // Sun
  assert.equal(sundayOf('2027-01-04'), '2027-01-10');
});

test('phase shifts hold a phase or start one early', () => {
  assert.equal(planDateFor('2027-02-01', []), '2027-02-01');
  const hold = [{ from: '2027-02-01', days: 7 }];
  assert.equal(phaseFor(planDateFor('2027-01-31', hold)).id, 1); // before the shift, unchanged
  assert.equal(phaseFor(planDateFor('2027-02-01', hold)).id, 1); // held a week
  assert.equal(phaseFor(planDateFor('2027-02-08', hold)).id, 2);
  const early = [{ from: '2027-01-25', days: -7 }];
  assert.equal(phaseFor(planDateFor('2027-01-25', early)).id, 2);
});

test('walking minutes per item', () => {
  assert.equal(walkMinutes('walk1', 1), 10);
  assert.equal(walkMinutes('walk2', 2), 15);
  assert.equal(walkMinutes('cardio', 3), 30);
  assert.equal(walkMinutes('water1', 3), 0);
});

test('quiet days count from the last thing logged', () => {
  const data = { weights: { '2027-01-04': 300 }, checks: { '2027-01-06': { walk1: true }, '2027-01-07': { walk1: false } }, sessions: [] };
  assert.equal(lastActivity(data), '2027-01-06');
  assert.equal(daysQuiet(data, '2027-01-09'), 3);
  assert.equal(daysQuiet({ weights: {}, checks: {}, sessions: [] }, '2027-01-09'), null);
});

test('phase readiness', () => {
  assert.equal(phaseReady(1, { gymDone: 6, gymPlanned: 8, walkDone: 20, walkPlanned: 30 }).ready, true);
  assert.equal(phaseReady(1, { gymDone: 4, gymPlanned: 8, walkDone: 30, walkPlanned: 30 }).ready, false);
  assert.equal(phaseReady(2, { gymPerWeek: [3, 3, 3, 2] }).ready, false);
  assert.equal(phaseReady(2, { gymPerWeek: [3, 4, 3, 3] }).ready, true);
  assert.equal(phaseReady(3, { liftsUp: true, weight4w: -3 }).ready, true);
  assert.equal(phaseReady(3, { liftsUp: true, weight4w: null }).ready, false);
});

test('check-in suggestions', () => {
  const base = { energy: 3, busy: 3, completion: 0.7, ready: true, changeSoon: false, changeAfter: false, lastPhase: false };
  assert.equal(suggestCheckin({ ...base, energy: 1 }).action, 'ease');
  assert.equal(suggestCheckin({ ...base, busy: 5, completion: 0.5 }).action, 'ease');
  assert.equal(suggestCheckin({ ...base, completion: 0.3 }).action, 'ease');
  assert.equal(suggestCheckin({ ...base, changeSoon: true, ready: false }).action, 'delay');
  assert.equal(suggestCheckin({ ...base, completion: 0.9, changeAfter: true }).action, 'early');
  assert.equal(suggestCheckin({ ...base, completion: 0.9 }).action, 'extra');
  assert.equal(suggestCheckin({ ...base, completion: 0.9, changeAfter: true, lastPhase: true }).action, 'extra');
  assert.equal(suggestCheckin(base).action, null);
});

test('lift series and progress', () => {
  const s = [
    { date: '2027-01-05', entries: [{ machine: 'Leg press', sets: 2, reps: 12, weight: 100 }] },
    { date: '2027-02-09', entries: [{ machine: 'Leg press', sets: 2, reps: 12, weight: 120 }, { machine: 'Row', sets: 2, reps: 10, weight: 0 }] },
  ];
  assert.deepEqual(liftSeries(s)['Leg press'].map((p) => p.weight), [100, 120]);
  assert.equal(liftSeries(s).Row, undefined);
  assert.equal(liftsMovingUp(s, '2027-02-10'), true);
  assert.equal(liftsMovingUp(s.slice(0, 1), '2027-02-10'), false);
});

test('measurement changes and countdown', () => {
  const m = { '2027-01-03': { waist: 50 }, '2027-02-03': { waist: 48.5, chest: 52 } };
  assert.equal(measureChanges(m).waist.change, -1.5);
  assert.equal(measureChanges(m).chest.count, 1);
  const c = countdown({ date: '2027-01-15', goals: [{ text: 'a', done: '2027-01-02' }, { text: 'b', done: null }] }, '2027-01-01');
  assert.equal(c.days, 14);
  assert.equal(c.done, 1);
  assert.equal(c.next.text, 'b');
  assert.equal(countdown(null, '2027-01-01'), null);
});
