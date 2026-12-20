// The 2027 plan: phases, dates and what each day asks for.
// Pure functions only, so they can be tested in Node.

export const PHASES = [
  {
    id: 0,
    name: 'Baseline',
    start: '2026-12-28',
    end: '2027-01-03',
    exercise: 'No changes. Let your phone count steps.',
    food: 'No changes. Weigh in each morning.',
    moveOn: 'You have a starting weight average and step count.',
  },
  {
    id: 1,
    name: 'Show up',
    start: '2027-01-04',
    end: '2027-01-31',
    exercise: 'Two 10-min treadmill walks each workday. Planet Fitness Tue and Thu at lunch (30 min).',
    food: 'Water bottle at the desk, refilled twice a day. Snacks go in a bowl, never eaten from the bag.',
    moveOn: '6 of 8 gym sessions done and walks most days.',
  },
  {
    id: 2,
    name: 'Build the base',
    start: '2027-02-01',
    end: '2027-03-14',
    exercise: 'Walks grow to 15 min each. Add a third gym day (Wed or a free weekend).',
    food: 'Swap one daily salty snack for a better salty option. Upgrade the Costco lunch.',
    moveOn: '3 gym sessions a week for 4 straight weeks.',
  },
  {
    id: 3,
    name: 'Progress',
    start: '2027-03-15',
    end: '2027-04-30',
    exercise: 'Add weight or reps each week. One 30-45 min treadmill or bike session on free weekends.',
    food: 'Eating out with a plan: one free meal a week, simple rules for the rest.',
    moveOn: 'Lifts moving up and the weekly weight average still trending down.',
  },
  {
    id: 4,
    name: 'Lock it in',
    start: '2027-05-01',
    end: '2027-06-30',
    exercise: 'Keep 3 gym days. Use the 15-min home bike fallback on busy weeks.',
    food: 'Prep snacks and lunches for the week. Keep easy staples stocked.',
    moveOn: 'Habits hold through a busy or disrupted week.',
  },
];

export const PLAN_START = PHASES[0].start;

// Dates are handled as local 'YYYY-MM-DD' strings to avoid time zone surprises.
export function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function daysBetween(a, b) {
  return Math.round((fromKey(b) - fromKey(a)) / 86400000);
}

export function phaseFor(key) {
  if (key < PLAN_START) return null;
  for (const p of PHASES) {
    if (key >= p.start && key <= p.end) return p;
  }
  return PHASES[PHASES.length - 1]; // after June, keep the last phase going
}

// The checklist for one day. Each item: { id, label, group, optional? }
export function itemsFor(key) {
  const phase = phaseFor(key);
  if (!phase) return [];
  const dow = fromKey(key).getDay(); // 0 Sun .. 6 Sat
  const weekday = dow >= 1 && dow <= 5;
  const weekend = !weekday;
  const items = [{ id: 'weigh', label: 'Morning weigh-in', group: 'Daily' }];

  if (phase.id === 0) return items;

  const walkMin = phase.id >= 2 ? 15 : 10;
  const gymDay = dow === 2 || dow === 4; // Tue, Thu
  const thirdGymDay = phase.id >= 2 && dow === 3; // Wed (or a free weekend)

  if (weekday) {
    if (gymDay) {
      items.push({ id: 'gym', label: 'Planet Fitness at lunch (30 min)', group: 'Move' });
    } else {
      items.push({ id: 'walk1', label: `Lunch treadmill walk (${walkMin} min)`, group: 'Move' });
    }
    items.push({ id: 'walk2', label: `Afternoon treadmill walk (${walkMin} min)`, group: 'Move' });
    if (thirdGymDay) {
      items.push({ id: 'gym3', label: 'Third gym session (or on a free weekend)', group: 'Move', optional: true });
    }
  }
  if (weekend && phase.id >= 3) {
    items.push({ id: 'cardio', label: 'Longer treadmill or bike session (30-45 min)', group: 'Move', optional: true });
  }
  if (weekend && phase.id === 2) {
    items.push({ id: 'gym3', label: 'Third gym session, if not done Wednesday', group: 'Move', optional: true });
  }

  items.push({ id: 'water1', label: 'Water bottle refill #1', group: 'Food' });
  items.push({ id: 'water2', label: 'Water bottle refill #2', group: 'Food' });
  items.push({ id: 'bowl', label: 'Snacks from a bowl, not the bag', group: 'Food' });

  if (phase.id >= 2) {
    items.push({ id: 'swap', label: 'Swapped a salty snack for a better one', group: 'Food' });
    if (weekday) items.push({ id: 'lunch', label: 'Higher-protein lunch', group: 'Food' });
  }
  const eatOutDay = dow === 1 || dow === 5 || weekend; // Mon, Fri dinner out; weekend pickup
  if (phase.id >= 3 && eatOutDay) {
    items.push({ id: 'eatout', label: 'Ate out with the plan (or used the free meal)', group: 'Food' });
  }
  if (phase.id >= 4 && dow === 0) {
    items.push({ id: 'prep', label: "Prep the week's snacks and lunches", group: 'Food' });
  }
  return items;
}

// Monday and Sunday of the Mon-Sun week holding `key`.
export function mondayOf(key) {
  const dow = fromKey(key).getDay();
  return addDays(key, -((dow + 6) % 7));
}
export function sundayOf(key) {
  return addDays(mondayOf(key), 6);
}

// The weekly check-in can hold a phase back a week or start the next one early.
// shifts: [{ from: 'YYYY-MM-DD', days }], days always a multiple of 7 so weekdays line up.
// Returns the date on the original plan calendar that `key` now follows.
export function planDateFor(key, shifts = []) {
  const total = shifts.filter((s) => s.from <= key).reduce((n, s) => n + s.days, 0);
  return total ? addDays(key, -total) : key;
}

// Minutes of walking a checked item stands for.
export function walkMinutes(itemId, phaseId) {
  if (itemId === 'walk1' || itemId === 'walk2') return phaseId >= 2 ? 15 : 10;
  if (itemId === 'cardio') return 30;
  return 0;
}
