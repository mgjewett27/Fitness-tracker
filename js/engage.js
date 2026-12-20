// Engagement logic: weekly check-in, phase readiness, non-scale progress, quiet-day nudge.
// Pure functions only, so they can be tested in Node.
import { addDays, daysBetween } from './plan.js';

// ---------- Quiet days ----------

// Most recent day with anything logged: a weigh-in, a checked item, a gym session,
// extra walking, a measurement or a check-in.
export function lastActivity(data) {
  const keys = [
    ...Object.keys(data.weights || {}),
    ...Object.entries(data.checks || {}).filter(([, v]) => Object.values(v).some(Boolean)).map(([k]) => k),
    ...(data.sessions || []).map((s) => s.date),
    ...Object.entries(data.walkExtra || {}).filter(([, v]) => v > 0).map(([k]) => k),
    ...Object.keys(data.measurements || {}),
    ...Object.values(data.checkins || {}).map((c) => c.doneOn).filter(Boolean),
  ];
  return keys.length ? keys.sort().at(-1) : null;
}

// Whole days since the last log, or null if nothing has been logged yet.
export function daysQuiet(data, today) {
  const last = lastActivity(data);
  if (!last || last > today) return last ? 0 : null;
  return daysBetween(last, today);
}

export const QUIET_DAYS = 3;

// ---------- Phase readiness ----------

// s: summary of recent weeks, built by the app:
//   weighIns7       weigh-ins in the last 7 days
//   gymDone, gymPlanned          scheduled gym sessions done / planned in the last 4 weeks
//   walkDone, walkPlanned        walk items done / planned in the last 4 weeks
//   gymPerWeek      sessions in each of the last 4 weeks, oldest first
//   liftsUp         a machine's weight or reps went up over the last 4 weeks
//   weight4w        change in 7-day average weight over 4 weeks (negative = down), or null
//   busyWeekHeld    a check-in rated busy 4+ still had 60%+ done
export function phaseReady(phaseId, s) {
  switch (phaseId) {
    case 0:
      return s.weighIns7 >= 5
        ? { ready: true, reason: `${s.weighIns7} weigh-ins this week gives a solid starting average.` }
        : { ready: false, reason: `${s.weighIns7} of 5 weigh-ins this week. A few more gives a starting average.` };
    case 1: {
      const gymOk = s.gymPlanned === 0 || s.gymDone / s.gymPlanned >= 0.75;
      const walkOk = s.walkPlanned === 0 || s.walkDone / s.walkPlanned >= 0.6;
      const reason = `${s.gymDone} of ${s.gymPlanned} gym sessions and ${s.walkDone} of ${s.walkPlanned} walks in the last 4 weeks.`;
      return { ready: gymOk && walkOk, reason };
    }
    case 2: {
      const weeks = s.gymPerWeek.filter((n) => n >= 3).length;
      return { ready: weeks >= 4, reason: `${weeks} of the last 4 weeks had 3 gym sessions.` };
    }
    case 3: {
      const down = s.weight4w != null && s.weight4w < 0;
      const parts = [s.liftsUp ? 'Lifts are moving up' : 'Lifts have not moved up yet',
        s.weight4w == null ? 'not enough weigh-ins to see the trend' : down ? 'the weekly average is trending down' : 'the weekly average is flat or up'];
      return { ready: s.liftsUp && down, reason: parts.join(' and ') + '.' };
    }
    default:
      return s.busyWeekHeld
        ? { ready: true, reason: 'Your habits held through a busy week.' }
        : { ready: false, reason: 'The test for this phase is holding habits through a busy week.' };
  }
}

// ---------- Weekly check-in suggestion ----------

// a: { energy 1-5, busy 1-5, completion 0-1, ready, changeSoon, changeAfter, lastPhase }
//   changeSoon   the plan moves to a new phase during the coming week
//   changeAfter  the plan moves to a new phase the week after that
// Returns { kind: 'ease' | 'hold' | 'add', action, title, detail }
//   action: 'ease' (lighter week), 'delay' (hold the phase a week), 'early' (start next phase a week early),
//           'extra' (pick one extra habit), or null (keep going)
export function suggestCheckin(a) {
  const pct = Math.round(a.completion * 100);
  if (a.energy <= 2 || a.completion < 0.4 || (a.busy >= 4 && a.completion < 0.6)) {
    return {
      kind: 'ease',
      action: 'ease',
      title: 'Ease off next week',
      detail: `${a.energy <= 2 ? 'Energy was low' : a.busy >= 4 ? 'It was a busy week' : `You got ${pct}% done`}, so next week gets lighter: weigh-ins and gym days are the goal and walks become a bonus.${
        a.changeSoon ? ' The next phase also waits a week.' : ''} A lighter week still counts.`,
      delay: a.changeSoon,
    };
  }
  if (a.changeSoon && !a.ready) {
    return {
      kind: 'hold',
      action: 'delay',
      title: 'Hold this phase one more week',
      detail: 'The next phase was due to start, but this one is not quite locked in yet. One more week makes the next step easier.',
    };
  }
  if (a.completion >= 0.8 && a.energy >= 3 && a.busy <= 3) {
    if (a.changeAfter && a.ready && !a.lastPhase) {
      return {
        kind: 'add',
        action: 'early',
        title: 'Start the next phase a week early',
        detail: `You got ${pct}% done and this phase's goal is already met. You can move on a week ahead of schedule.`,
      };
    }
    return {
      kind: 'add',
      action: 'extra',
      title: 'Add one small thing',
      detail: `You got ${pct}% done with energy to spare. Pick one extra for next week, or keep it as is.`,
    };
  }
  return {
    kind: 'hold',
    action: null,
    title: 'Hold steady',
    detail: `You got ${pct}% done. Keep the same plan next week. Steady weeks are how this works.`,
  };
}

export const EXTRAS = [
  'Add 5 minutes to one walk each workday',
  'One 15-minute bike ride on a free evening',
  'A 10-minute walk after dinner, twice this week',
  'Add one set on your first gym machine',
  'One extra glass of water with dinner each day',
];

export const SLIPPED = [
  { id: 'weigh', label: 'Weigh-ins' },
  { id: 'walks', label: 'Walks' },
  { id: 'gym', label: 'Gym' },
  { id: 'water', label: 'Water' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'food', label: 'Eating out' },
];

// ---------- Non-scale progress ----------

// Per machine, one point per session: the weight (and reps) logged that day. Oldest first.
export function liftSeries(sessions) {
  const out = {};
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of s.entries) {
      if (!e.weight) continue;
      (out[e.machine] = out[e.machine] || []).push({ date: s.date, weight: e.weight, reps: e.reps, sets: e.sets });
    }
  }
  return out;
}

// True if any machine's latest weight (or reps at the same weight) beats where it was 4+ weeks earlier.
export function liftsMovingUp(sessions, key) {
  const series = liftSeries(sessions.filter((s) => s.date <= key));
  const cutoff = addDays(key, -28);
  return Object.values(series).some((pts) => {
    const before = pts.filter((p) => p.date <= cutoff).at(-1) || (pts.length > 1 && pts[0].date < key ? pts[0] : null);
    const now = pts.at(-1);
    if (!before || before === now) return false;
    return now.weight > before.weight || (now.weight === before.weight && now.reps > before.reps);
  });
}

export const MEASURES = [
  { id: 'waist', label: 'Waist' },
  { id: 'chest', label: 'Chest' },
  { id: 'hips', label: 'Hips' },
  { id: 'arm', label: 'Upper arm' },
  { id: 'thigh', label: 'Thigh' },
];

// First and latest value for each tape measurement. Negative change = smaller.
export function measureChanges(measurements) {
  const dates = Object.keys(measurements).sort();
  const out = {};
  for (const { id } of MEASURES) {
    const vals = dates.map((d) => measurements[d][id]).filter((v) => typeof v === 'number' && v > 0);
    if (vals.length) out[id] = { first: vals[0], latest: vals.at(-1), change: vals.at(-1) - vals[0], count: vals.length };
  }
  return out;
}

// ---------- Milestone countdown ----------

export const GOAL_IDEAS = [
  'Walk 30 minutes without stopping',
  'Climb two flights of stairs without stopping',
  'Get down on the floor and back up without using my hands',
  'Carry a heavy load up the stairs without getting winded',
  'Leg press my target weight',
  'Fit comfortably in my next size down',
];

export function countdown(milestone, today) {
  if (!milestone || !milestone.date) return null;
  const days = daysBetween(today, milestone.date);
  const goals = milestone.goals || [];
  return { days, weeks: Math.floor(days / 7), done: goals.filter((g) => g.done).length, total: goals.length, next: goals.find((g) => !g.done) || null };
}
