import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEALS, SNACKS, suggestWeek, shoppingList, planWeekFor, weekdayIndex, mealById, gymFriendly, GYM_DAYS } from '../js/food.js';

test('every meal is complete and buys from Meijer or Costco', () => {
  const ids = new Set();
  for (const m of MEALS) {
    assert.ok(!ids.has(m.id), `duplicate id ${m.id}`);
    ids.add(m.id);
    assert.ok(m.name && m.how && m.why && m.minutes > 0, m.id);
    for (const [store] of m.buy) assert.ok(['meijer', 'costco'].includes(store), m.id);
  }
  for (const s of SNACKS) assert.ok(['meijer', 'costco'].includes(s.store), s.id);
});

test('gym days only get quick meals, no repeats, at most one treat', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const week = suggestWeek({ seed });
    assert.equal(week.length, 5);
    assert.ok(week.every(Boolean), `seed ${seed} left a day empty`);
    for (const i of GYM_DAYS) assert.ok(gymFriendly(mealById(week[i])), `seed ${seed}`);
    const nonPrep = week.filter((id) => mealById(id).kind !== 'prep');
    assert.equal(new Set(nonPrep).size, nonPrep.length, `seed ${seed} repeats a meal`);
    assert.ok(week.filter((id) => mealById(id).treat).length <= 1);
    const preps = new Set(week.filter((id) => mealById(id).kind === 'prep'));
    assert.ok(preps.size <= 1, 'at most one Sunday prep recipe');
  }
});

test('favorites and custom meals show up, locked days stay', () => {
  const custom = [{ id: 'c1', name: 'Leftover dinner', store: 'meijer', minutes: 3 }];
  const week = suggestWeek({ favorites: ['c1', 'yogurt'], custom, seed: 7 });
  assert.ok(week.includes('c1'));
  assert.ok(week.includes('yogurt'));
  const prev = ['potpie', 'eggbites', 'deli', 'yogurt', 'wrap'];
  const next = suggestWeek({ seed: 3, prev, locked: [0, 3] });
  assert.equal(next[0], 'potpie');
  assert.equal(next[3], 'yogurt');
  assert.equal(next.filter((id) => id === 'potpie').length, 1);
});

test('a slow custom meal is kept off gym days', () => {
  const custom = [{ id: 'slow', name: 'Stir fry', store: 'meijer', minutes: 20 }];
  for (let seed = 1; seed <= 50; seed++) {
    const week = suggestWeek({ favorites: ['slow'], custom, seed });
    for (const i of GYM_DAYS) assert.notEqual(week[i], 'slow');
  }
});

test('shopping list merges items by store without repeats', () => {
  const list = shoppingList(['wrap', 'quesadilla', 'wrap'], ['pickles', 'jerky']);
  assert.deepEqual(list.costco.filter((x) => x === 'Rotisserie chicken').length, 1);
  assert.ok(list.costco.includes('Beef jerky or meat sticks'));
  assert.ok(list.meijer.includes('Dill pickle spears'));
  assert.ok(list.meijer.includes('Salsa'));
  const custom = [{ id: 'c1', name: 'Costco chicken bake', store: 'costco', minutes: 4 }];
  assert.ok(shoppingList(['c1'], [], custom).costco.includes('Costco chicken bake'));
});

test('plan week switches to next week from Friday', () => {
  assert.equal(planWeekFor('2027-01-06'), '2027-01-04'); // Wed
  assert.equal(planWeekFor('2027-01-08'), '2027-01-11'); // Fri
  assert.equal(planWeekFor('2027-01-10'), '2027-01-11'); // Sun
  assert.equal(weekdayIndex('2027-01-05'), 1); // Tue
  assert.equal(weekdayIndex('2027-01-09'), -1); // Sat
});
