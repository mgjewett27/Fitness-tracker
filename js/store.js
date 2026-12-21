// All data lives in this browser's localStorage. Nothing is sent anywhere.
const KEY = 'fitness-tracker.v1';

export const DEFAULT_MACHINES = [
  'Leg press',
  'Chest press',
  'Lat pulldown',
  'Seated row',
  'Shoulder press',
];

function empty() {
  return {
    checks: {}, weights: {}, sessions: [], machines: [...DEFAULT_MACHINES],
    // Engagement features
    checkins: {},      // { sundayKey: { energy, busy, slipped: [], note, suggestion, applied } }
    weekMode: {},      // { mondayKey: 'ease' }  lighter week: walks become optional
    extras: {},        // { mondayKey: 'text' }  one extra habit for that week
    shifts: [],        // [{ from: mondayKey, days: +7 | -7 }]  phase held back or started early
    walkExtra: {},     // { dayKey: minutes }  walking outside the checklist
    measurements: {},  // { dayKey: { waist, chest, hips, arm, thigh, photo } }
    milestone: null,   // { date, label, goals: [{ id, text, reward, done }] }  stays on this phone
    nudges: false,     // phone notification after 3 quiet days
    // Food
    lunches: {},       // { mondayKey: { days: [mealId x5], picked: [weekday indexes chosen by hand], seed } }
    shop: {},          // { mondayKey: { checked: { item: true }, extra: [{ store, item }] } }
    snackPicks: [],    // snack ids to keep on the shopping list
    favMeals: [],      // meal ids marked as favorites
    myMeals: [],       // [{ id, name, store, minutes }]  lunches added by hand
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return { ...empty(), ...JSON.parse(raw) };
  } catch {
    return empty();
  }
}

export function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function exportJson(data) {
  return JSON.stringify(data, null, 2);
}

export function importJson(text) {
  const parsed = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || !('weights' in parsed)) {
    throw new Error('That file does not look like a Fitness Tracker backup.');
  }
  return { ...empty(), ...parsed };
}
