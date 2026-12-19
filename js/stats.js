// Weight and progress math. Pure functions.
import { addDays } from './plan.js';

// weights: { 'YYYY-MM-DD': number }. Average of entries in the 7 days ending on `key`.
export function weekAverage(weights, key) {
  const vals = [];
  for (let i = 0; i < 7; i++) {
    const v = weights[addDays(key, -i)];
    if (typeof v === 'number' && !Number.isNaN(v)) vals.push(v);
  }
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// This week's average vs the 7 days before it. Negative = down.
export function weekChange(weights, key) {
  const now = weekAverage(weights, key);
  const prev = weekAverage(weights, addDays(key, -7));
  if (now == null || prev == null) return null;
  return now - prev;
}

// Weekly averages for weeks ending on Sundays, oldest first, from the first entry to `key`.
export function weeklySeries(weights, key) {
  const dates = Object.keys(weights).sort();
  if (!dates.length) return [];
  let end = dates[0];
  // Move to the first Sunday on or after the first entry.
  while (new Date(end + 'T12:00').getDay() !== 0) end = addDays(end, 1);
  const out = [];
  while (end <= addDays(key, 6)) {
    const avg = weekAverage(weights, end);
    if (avg != null) out.push({ weekEnding: end, avg });
    end = addDays(end, 7);
  }
  return out;
}

// Latest logged set for each machine across sessions (sessions sorted by date).
export function lastByMachine(sessions) {
  const out = {};
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    for (const e of s.entries) out[e.machine] = { ...e, date: s.date };
  }
  return out;
}

// Never miss twice: count of consecutive scheduled gym sessions without two misses in a row.
// gymDays: sorted list of scheduled gym dates up to today; done: Set of dates with a session.
export function neverMissTwiceStreak(gymDays, done) {
  let streak = 0;
  let misses = 0;
  for (let i = gymDays.length - 1; i >= 0; i--) {
    if (done.has(gymDays[i])) {
      streak++;
      misses = 0;
    } else {
      misses++;
      if (misses >= 2) break;
    }
  }
  return streak;
}
