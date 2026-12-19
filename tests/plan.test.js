import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phaseFor, itemsFor, addDays } from '../js/plan.js';
import { weekAverage, weekChange, weeklySeries, lastByMachine, neverMissTwiceStreak } from '../js/stats.js';

const ids = (key) => itemsFor(key).map((i) => i.id);

test('phases by date', () => {
  assert.equal(phaseFor('2026-12-20'), null);
  assert.equal(phaseFor('2026-12-28').id, 0);
  assert.equal(phaseFor('2027-01-03').id, 0);
  assert.equal(phaseFor('2027-01-04').id, 1);
  assert.equal(phaseFor('2027-03-15').id, 3);
  assert.equal(phaseFor('2027-08-01').id, 4);
});

test('baseline week is weigh-in only', () => {
  assert.deepEqual(ids('2026-12-29'), ['weigh']);
});

test('phase 1: gym replaces the lunch walk on Tue/Thu', () => {
  assert.deepEqual(ids('2027-01-05'), ['weigh', 'gym', 'walk2', 'water1', 'water2', 'bowl']); // Tue
  assert.deepEqual(ids('2027-01-06'), ['weigh', 'walk1', 'walk2', 'water1', 'water2', 'bowl']); // Wed
  assert.deepEqual(ids('2027-01-09'), ['weigh', 'water1', 'water2', 'bowl']); // Sat, no exercise required
});

test('later phases add habits', () => {
  assert.ok(ids('2027-02-03').includes('gym3')); // Wed in phase 2
  assert.ok(itemsFor('2027-02-03').find((i) => i.id === 'walk1').label.includes('15 min'));
  assert.ok(ids('2027-03-19').includes('eatout')); // Fri in phase 3
  assert.ok(ids('2027-05-02').includes('prep')); // Sun in phase 4
  assert.ok(itemsFor('2027-03-20').find((i) => i.id === 'cardio').optional);
});

test('weekly average and change', () => {
  const w = {};
  for (let i = 0; i < 14; i++) w[addDays('2027-01-01', i)] = i < 7 ? 300 : 298;
  assert.equal(weekAverage(w, '2027-01-14'), 298);
  assert.equal(weekChange(w, '2027-01-14'), -2);
  assert.equal(weekAverage({}, '2027-01-14'), null);
  assert.equal(weekChange({ '2027-01-14': 300 }, '2027-01-14'), null);
});

test('weekly series ends on Sundays', () => {
  const w = { '2027-01-01': 300, '2027-01-08': 298 };
  const s = weeklySeries(w, '2027-01-10');
  assert.deepEqual(s.map((x) => x.weekEnding), ['2027-01-03', '2027-01-10']);
});

test('last values per machine', () => {
  const s = [
    { date: '2027-01-07', entries: [{ machine: 'Leg press', sets: 2, reps: 12, weight: 120 }] },
    { date: '2027-01-05', entries: [{ machine: 'Leg press', sets: 2, reps: 10, weight: 100 }] },
  ];
  assert.equal(lastByMachine(s)['Leg press'].weight, 120);
});

test('never miss twice', () => {
  const days = ['a', 'b', 'c', 'd', 'e'];
  assert.equal(neverMissTwiceStreak(days, new Set(['a', 'b', 'c', 'd', 'e'])), 5);
  assert.equal(neverMissTwiceStreak(days, new Set(['a', 'b', 'd', 'e'])), 4); // one miss is fine
  assert.equal(neverMissTwiceStreak(days, new Set(['a', 'd', 'e'])), 2); // two in a row ends it
});
