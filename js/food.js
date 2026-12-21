// Quick lunches and snacks from Meijer and Costco, a weekly lunch plan and a shopping list.
// Pure functions only, so they can be tested in Node.
// Store stock changes, so meals name the kind of product, not an exact item. No calorie targets here
// (the plan leaves those to a doctor); "protein" is a rough guide to read on the label.
import { addDays, fromKey, mondayOf } from './plan.js';

export const STORES = { meijer: 'Meijer', costco: 'Costco' };

// kind: 'heat' (ready to heat), 'build' (put together), 'prep' (cook on Sunday, reheat at lunch)
// minutes: hands-on time at lunch. gym: fine on a gym day (5 minutes or less).
// buy: [store, item]. The same item name in two meals shows once on the list.
export const MEALS = [
  // Ones you already eat, with small upgrades
  {
    id: 'bolognese', name: 'Costco turkey Bolognese bowl', kind: 'heat', minutes: 4, protein: 'high', current: true,
    how: 'Heat as the package says. Add a handful of bagged salad or baby carrots on the side.',
    why: 'Already a good pick: turkey, a set portion, done in minutes.',
    buy: [['costco', 'Turkey Bolognese bowls'], ['costco', 'Baby carrots']],
  },
  {
    id: 'deli', name: 'Deli sandwich, built up', kind: 'build', minutes: 5, protein: 'high', current: true,
    how: 'Double the meat, one slice of cheese, lettuce, tomato and mustard. Pickle spear and baby carrots instead of chips.',
    why: 'Same sandwich, more protein to keep you full, and the side is where most of the change is.',
    buy: [['meijer', 'Sliced deli turkey or ham'], ['meijer', 'Sliced cheese'], ['meijer', 'Whole wheat bread or thins'], ['meijer', 'Dill pickle spears'], ['costco', 'Baby carrots']],
  },
  {
    id: 'potpie', name: 'Marie Callender\'s chicken pot pie', kind: 'heat', minutes: 2, protein: 'medium', current: true, treat: true,
    how: 'Keep it as a once-a-week comfort lunch. Pair it with a cheese stick or Greek yogurt cup instead of a second snack later.',
    why: 'Mostly crust, so it fills you up less than its size suggests. Once a week is a fine place for it.',
    buy: [['meijer', 'Marie Callender\'s chicken pot pies'], ['costco', 'String cheese']],
  },
  // Ready to heat
  {
    id: 'powerbowl', name: 'Frozen protein bowl', kind: 'heat', minutes: 4, protein: 'high',
    how: 'Look for bowls with 20 g or more protein (Healthy Choice Power Bowls, Lean Cuisine protein bowls, store brand). Heat and eat.',
    why: 'Same convenience as a pot pie with more protein and a set portion.',
    buy: [['meijer', 'Frozen protein bowls (20 g+ protein)']],
  },
  {
    id: 'eggbites', name: 'Egg bites and fruit', kind: 'heat', minutes: 2, protein: 'high',
    how: 'Microwave two egg bites. Add a banana, apple or cup of grapes.',
    why: 'Fastest real lunch on the list. Good on gym days.',
    buy: [['costco', 'Kirkland egg bites'], ['meijer', 'Fruit for the week']],
  },
  {
    id: 'chili', name: 'Chili cup with cheese', kind: 'heat', minutes: 3, protein: 'medium',
    how: 'Heat a microwavable chili or soup cup. Top with shredded cheese. Crackers on the side if you want.',
    why: 'Warm, salty and filling, which helps with the afternoon snack pull.',
    buy: [['meijer', 'Microwave chili cups'], ['costco', 'Shredded cheese']],
  },
  // Put together
  {
    id: 'caesar', name: 'Chicken Caesar salad kit', kind: 'build', minutes: 3, protein: 'high',
    how: 'Dump half a Caesar salad kit in a bowl. Add a big handful of ready grilled chicken strips (warm them 45 seconds if you like).',
    why: 'Feels like a restaurant lunch. The chicken makes it a meal, not a side.',
    buy: [['costco', 'Caesar salad kit'], ['costco', 'Grilled chicken strips (fridge or freezer)']],
  },
  {
    id: 'wrap', name: 'Rotisserie chicken wrap', kind: 'build', minutes: 5, protein: 'high',
    how: 'Pull chicken from a rotisserie chicken on Sunday and keep it in a container. Wrap with lettuce, cheese and ranch or buffalo sauce in a large low-carb tortilla.',
    why: 'One $5 chicken covers two or three lunches.',
    buy: [['costco', 'Rotisserie chicken'], ['costco', 'Low-carb tortillas'], ['meijer', 'Shredded lettuce'], ['costco', 'Shredded cheese']],
  },
  {
    id: 'quesadilla', name: 'Chicken quesadilla', kind: 'build', minutes: 5, protein: 'high',
    how: 'Rotisserie chicken and cheese in a low-carb tortilla, 2 minutes a side in a pan (or 1 minute in the microwave). Salsa to dip.',
    why: 'Hot and satisfying, and uses the same chicken and tortillas as the wrap.',
    buy: [['costco', 'Rotisserie chicken'], ['costco', 'Low-carb tortillas'], ['costco', 'Shredded cheese'], ['meijer', 'Salsa']],
  },
  {
    id: 'burritobowl', name: 'Chicken burrito bowl', kind: 'build', minutes: 5, protein: 'high',
    how: 'Microwave a rice cup (90 seconds). Top with warm chicken, a scoop of black beans, salsa, cheese and lettuce.',
    why: 'Chipotle style for a fraction of the price, ready faster than delivery.',
    buy: [['meijer', 'Microwave rice cups'], ['costco', 'Rotisserie chicken'], ['meijer', 'Canned black beans'], ['meijer', 'Salsa'], ['costco', 'Shredded cheese'], ['meijer', 'Shredded lettuce']],
  },
  {
    id: 'tuna', name: 'Tuna or chicken salad snack plate', kind: 'build', minutes: 3, protein: 'high',
    how: 'One tuna or chicken pouch (or Kirkland canned chicken with a spoon of mayo), crackers, a cheese stick and a pickle.',
    why: 'Salty and crunchy without the snack bag. Nothing to heat.',
    buy: [['costco', 'Tuna or chicken pouches'], ['meijer', 'Whole grain crackers'], ['costco', 'String cheese'], ['meijer', 'Dill pickle spears']],
  },
  {
    id: 'yogurt', name: 'Greek yogurt bowl', kind: 'build', minutes: 2, protein: 'high',
    how: 'A big scoop of plain Greek yogurt, frozen berries (thawed in the fridge overnight), a little granola and honey.',
    why: 'Light enough before the gym, and a lot of protein for how fast it is.',
    buy: [['costco', 'Kirkland Greek yogurt (plain)'], ['costco', 'Frozen berries'], ['meijer', 'Granola']],
  },
  // Sunday prep, quick reheat
  {
    id: 'tacomeat', name: 'Turkey taco bowls', kind: 'prep', minutes: 2, protein: 'high',
    how: 'Sunday: brown a pack of ground turkey with taco seasoning (15 min), split into 4 containers with rice. Lunch: reheat, add salsa and cheese.',
    why: 'Four lunches from one pan. Reheats in 2 minutes.',
    buy: [['costco', 'Ground turkey'], ['meijer', 'Taco seasoning'], ['meijer', 'Microwave rice cups'], ['meijer', 'Salsa'], ['costco', 'Shredded cheese']],
  },
  {
    id: 'chickenrice', name: 'Chicken, rice and veggie boxes', kind: 'prep', minutes: 2, protein: 'high',
    how: 'Sunday: split grilled chicken strips, microwave rice and a steamer bag of frozen veggies into 4 containers. Add a sauce you like (teriyaki, buffalo, BBQ).',
    why: 'Takes 10 minutes on Sunday and makes four weekday lunches.',
    buy: [['costco', 'Grilled chicken strips (fridge or freezer)'], ['meijer', 'Microwave rice cups'], ['costco', 'Frozen steamer veggies'], ['meijer', 'A sauce you like']],
  },
];

// Better salty and snacky options, aimed at the Chex Mix and pretzel habit.
export const SNACKS = [
  { id: 'popcorn', name: 'Light popcorn (single bags)', store: 'costco', swapFor: 'Chex Mix' },
  { id: 'jerky', name: 'Beef jerky or meat sticks', store: 'costco', swapFor: 'pretzels' },
  { id: 'pistachios', name: 'Pistachios, 100-calorie packs', store: 'costco', swapFor: 'Chex Mix' },
  { id: 'cheese', name: 'String cheese', store: 'costco', swapFor: 'filled pretzels' },
  { id: 'seaweed', name: 'Roasted seaweed snacks', store: 'costco', swapFor: 'chips' },
  { id: 'pickles', name: 'Dill pickle spears', store: 'meijer', swapFor: 'chips' },
  { id: 'edamame', name: 'Frozen edamame (salted)', store: 'meijer', swapFor: 'pretzels' },
  { id: 'chickpeas', name: 'Roasted chickpeas', store: 'meijer', swapFor: 'Chex Mix' },
  { id: 'pepperoni', name: 'Turkey pepperoni and cheese', store: 'meijer', swapFor: 'filled pretzels' },
  { id: 'yogurtcup', name: 'Greek yogurt cups', store: 'meijer', swapFor: 'something sweet' },
];

export const KIND_LABEL = { heat: 'Ready to heat', build: 'Put together', prep: 'Sunday prep' };
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const GYM_DAYS = [1, 3]; // indexes into WEEKDAYS: Tue, Thu
export const GYM_MAX_MINUTES = 5;

export function allMeals(custom = []) {
  return [...MEALS, ...custom.map((m) => ({ kind: 'build', protein: '', buy: [], how: '', why: '', ...m, custom: true }))];
}

export function mealById(id, custom = []) {
  return allMeals(custom).find((m) => m.id === id) || null;
}

export const gymFriendly = (m) => m.minutes <= GYM_MAX_MINUTES;

// Weekday index (0 Mon .. 4 Fri) of a date, or -1 on weekends.
export function weekdayIndex(key) {
  const dow = fromKey(key).getDay();
  return dow >= 1 && dow <= 5 ? dow - 1 : -1;
}

// Which week to plan: this week Monday to Thursday, next week from Friday on (shopping is on weekends).
export function planWeekFor(key) {
  const dow = fromKey(key).getDay();
  const mon = mondayOf(key);
  return dow === 0 || dow >= 5 ? addDays(mon, 7) : mon;
}

// Small seeded random so "shuffle" gives a new mix each press but tests are repeatable.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Suggest five weekday lunches. Rules: gym days only get 5-minute meals, no meal twice,
// at most one treat, favorites first, and at most one Sunday-prep recipe (it covers several days).
// prev: an existing plan to keep locked days from. locked: weekday indexes to keep.
export function suggestWeek({ favorites = [], custom = [], seed = 1, prev = [], locked = [] } = {}) {
  const rand = rng(seed);
  const meals = allMeals(custom);
  const score = (m) => (favorites.includes(m.id) ? 2 : 0) + (m.current ? 0.5 : 0) + rand() * 1.5;
  const ranked = [...meals].sort((a, b) => score(b) - score(a));
  const out = [null, null, null, null, null];
  const used = new Set();
  for (const i of locked) if (prev[i]) { out[i] = prev[i]; used.add(prev[i]); }
  const has = (pred) => out.some((id) => id && pred(mealById(id, custom) || {}));

  // A Sunday-prep recipe fills Mon, Wed and Fri when those are open: cook once, eat three times.
  const prep = ranked.find((m) => m.kind === 'prep' && !used.has(m.id));
  if (prep && !has((m) => m.kind === 'prep') && [0, 2, 4].filter((i) => !out[i]).length >= 2 && rand() < 0.6) {
    for (const i of [0, 2, 4]) if (!out[i]) out[i] = prep.id;
    used.add(prep.id);
  }
  // Gym days first, since they have the tighter rule.
  const order = [...GYM_DAYS, ...[0, 2, 4]];
  for (const i of order) {
    if (out[i]) continue;
    const pick = ranked.find((m) => !used.has(m.id) && (!GYM_DAYS.includes(i) || gymFriendly(m)) && !(m.treat && has((x) => x.treat)) && m.kind !== 'prep');
    if (pick) { out[i] = pick.id; used.add(pick.id); }
  }
  return out;
}

// Shopping list for a week of lunches plus chosen snacks: { meijer: [...], costco: [...] }, sorted, no repeats.
export function shoppingList(week = [], snackIds = [], custom = []) {
  const list = { meijer: new Set(), costco: new Set() };
  for (const id of new Set(week.filter(Boolean))) {
    const m = mealById(id, custom);
    if (!m) continue;
    for (const [store, item] of m.buy || []) list[store]?.add(item);
    if (m.custom && m.store && list[m.store] && !(m.buy || []).length) list[m.store].add(m.name);
  }
  for (const id of snackIds) {
    const s = SNACKS.find((x) => x.id === id);
    if (s) list[s.store].add(s.name);
  }
  return { meijer: [...list.meijer].sort(), costco: [...list.costco].sort() };
}
