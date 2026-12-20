import { PHASES, PLAN_START, phaseFor, itemsFor, toKey, addDays, daysBetween, fromKey, mondayOf, planDateFor, walkMinutes } from './plan.js';
import { weekAverage, weekChange, weeklySeries, lastByMachine, neverMissTwiceStreak } from './stats.js';
import {
  lastActivity, daysQuiet, QUIET_DAYS, phaseReady, suggestCheckin, EXTRAS, SLIPPED,
  liftSeries, liftsMovingUp, MEASURES, measureChanges, GOAL_IDEAS, countdown,
} from './engage.js';
import { load, save, exportJson, importJson } from './store.js';

let data = load();
let tab = 'today';
let flash = ''; // one-time message shown at the top of the next screen
let ci = null; // weekly check-in in progress
let nudgeNote = '';
const $ = (sel) => document.querySelector(sel);

function today() {
  const override = new URLSearchParams(location.search).get('date'); // for testing
  return override || toKey(new Date());
}

function fmtDate(key, opts = { weekday: 'long', month: 'long', day: 'numeric' }) {
  return fromKey(key).toLocaleDateString(undefined, opts);
}
const short = (key) => fmtDate(key, { month: 'short', day: 'numeric' });

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function commit() {
  save(data);
  syncMeta();
  render();
}

function go(next) {
  tab = next;
  render();
  window.scrollTo(0, 0);
}

// ---------- Plan with check-in adjustments ----------
// The weekly check-in can hold a phase back a week, start one early, make a week lighter,
// or add one extra habit. These helpers apply that on top of the fixed plan.
const pd = (key) => planDateFor(key, data.shifts);
const phaseAt = (key) => phaseFor(pd(key));

function itemsAt(key) {
  const base = itemsFor(pd(key));
  if (!base.length) return base;
  const mon = mondayOf(key);
  const ease = data.weekMode[mon] === 'ease';
  const items = base.map((i) => (ease && /^walk/.test(i.id) ? { ...i, optional: true } : i));
  if (data.extras[mon]) items.push({ id: 'extra', label: `This week's extra: ${data.extras[mon]}`, group: 'Move', optional: true });
  return items;
}

// Real start and end dates of each phase, after any shifts.
function phaseDates() {
  const out = {};
  for (let d = PLAN_START, i = 0; i < 400; d = addDays(d, 1), i++) {
    if (pd(d) > PHASES.at(-1).end) break;
    const p = phaseAt(d);
    if (!p) continue;
    out[p.id] = out[p.id] || { start: d };
    out[p.id].end = d;
  }
  for (const p of PHASES) if (!out[p.id]) out[p.id] = { start: p.start, end: p.end };
  return out;
}

// ---------- Today ----------
function isDone(key, id) {
  if (id === 'weigh') return typeof data.weights[key] === 'number';
  if (id === 'gym' || id === 'gym3') {
    if (data.sessions.some((s) => s.date === key)) return true;
  }
  return !!(data.checks[key] && data.checks[key][id]);
}

function toggle(key, id) {
  data.checks[key] = data.checks[key] || {};
  data.checks[key][id] = !data.checks[key][id];
  commit();
}

function gymStreak(key) {
  const days = [];
  for (let d = PLAN_START; d <= key; d = addDays(d, 1)) {
    if (itemsAt(d).some((i) => i.id === 'gym')) days.push(d);
  }
  const done = new Set();
  for (const d of days) if (isDone(d, 'gym')) done.add(d);
  // Today's session doesn't count as missed until the day is over.
  if (days.length && days[days.length - 1] === key && !done.has(key)) days.pop();
  return neverMissTwiceStreak(days, done);
}

function walkMinutesOn(key) {
  const phase = phaseAt(key);
  let min = data.walkExtra[key] || 0;
  if (phase) for (const it of itemsFor(pd(key))) if (isDone(key, it.id)) min += walkMinutes(it.id, phase.id);
  return min;
}

// The Sunday whose week a check-in covers: today on Sunday, otherwise last Sunday.
function checkinSunday(key) {
  return fromKey(key).getDay() === 0 ? key : addDays(mondayOf(key), -1);
}

function renderNudge(key) {
  const quiet = daysQuiet(data, key);
  if (quiet == null || quiet < QUIET_DAYS) return '';
  return `
    <section class="card nudge">
      <p class="eyebrow">Welcome back</p>
      <h2>No catching up needed</h2>
      <p>It's been ${quiet} days since your last log. That's normal. Just log today's weight below and you're back on track.</p>
    </section>`;
}

function renderCheckinPrompt(key) {
  const sun = checkinSunday(key);
  const dow = fromKey(key).getDay();
  if (dow > 2 || sun < addDays(PLAN_START, 6) || data.checkins[sun]) return '';
  return `
    <section class="card prompt">
      <p class="eyebrow">Weekly check-in · 2 minutes</p>
      <h3>How did the week ending ${short(sun)} go?</h3>
      <p class="muted">Three quick questions, then a suggestion for next week: ease off, hold steady, or add one thing.</p>
      <button class="primary" data-checkin="start">Start check-in</button>
    </section>`;
}

function renderWeekNotes(key) {
  const mon = mondayOf(key);
  const notes = [];
  if (data.weekMode[mon] === 'ease') notes.push('<strong>Lighter week.</strong> Weigh-ins and gym days are the goal. Walks are a bonus.');
  const shift = data.shifts.find((s) => s.from === mon);
  const phase = phaseAt(key);
  if (shift && phase) {
    notes.push(shift.days > 0
      ? `<strong>Holding Phase ${phase.id} one more week.</strong> The next step waits until it feels solid.`
      : `<strong>Phase ${phase.id} started a week early.</strong> You earned it.`);
  }
  return notes.length ? `<section class="card note">${notes.map((n) => `<p>${n}</p>`).join('')}</section>` : '';
}

function renderCountdownMini(key) {
  const c = countdown(data.milestone, key);
  if (!c || c.days < 0) return '';
  return `
    <section class="card mini">
      <div><strong>${c.days}</strong> day${c.days === 1 ? '' : 's'} to ${esc(data.milestone.label || 'the big day')}</div>
      <div class="muted">${c.next ? `Next goal: ${esc(c.next.text)}` : c.total ? `All ${c.total} goals done` : 'Add a few goals to work toward'}</div>
      <button class="link" data-goto="progress">See progress &rarr;</button>
    </section>`;
}

function renderToday() {
  const key = today();
  const phase = phaseAt(key);
  if (!phase) {
    const n = daysBetween(key, PLAN_START);
    return `
      <section class="card hero">
        <p class="eyebrow">Getting ready</p>
        <h2>Baseline week starts in ${n} day${n === 1 ? '' : 's'}</h2>
        <p>On ${fmtDate(PLAN_START)}, start weighing in each morning. Nothing else changes that week.</p>
      </section>
      <section class="card">
        <h3>Before January 4</h3>
        <ul class="plain">
          <li>Turn on step counting on your phone</li>
          <li>Find a primary care doctor and book a check-up</li>
          <li>Buy a large water bottle for the desk</li>
          <li>Pick a snack bowl and move snack bags out of the office</li>
          <li>Set up your countdown and goals on the Progress tab</li>
        </ul>
      </section>
      ${renderWeighIn(key)}
      ${renderCountdownMini(key)}`;
  }
  const items = itemsAt(key);
  const groups = {};
  for (const it of items) (groups[it.group] = groups[it.group] || []).push(it);
  const required = items.filter((i) => !i.optional);
  const doneCount = required.filter((i) => isDone(key, i.id)).length;
  const streak = gymStreak(key);
  const extraWalk = data.walkExtra[key];

  return `
    ${renderNudge(key)}
    ${renderCheckinPrompt(key)}
    <section class="card hero">
      <p class="eyebrow">Phase ${phase.id}: ${esc(phase.name)}</p>
      <h2>${fmtDate(key)}</h2>
      <div class="progress" role="progressbar" aria-valuenow="${doneCount}" aria-valuemax="${required.length}">
        <span style="width:${required.length ? (100 * doneCount) / required.length : 0}%"></span>
      </div>
      <p class="muted">${doneCount} of ${required.length} done${phase.id >= 1 ? ` · Gym streak: ${streak}` : ''}</p>
    </section>
    ${renderWeekNotes(key)}
    ${renderWeighIn(key)}
    ${Object.entries(groups)
      .filter(([g]) => g !== 'Daily')
      .map(
        ([g, list]) => `
      <section class="card">
        <h3>${g}</h3>
        ${list
          .map(
            (it) => `
          <button class="check ${isDone(key, it.id) ? 'done' : ''}" data-check="${it.id}" aria-pressed="${isDone(key, it.id)}">
            <span class="box" aria-hidden="true"></span>
            <span>${esc(it.label)}${it.optional ? ' <em>(optional)</em>' : ''}</span>
          </button>`
          )
          .join('')}
        ${list.some((i) => i.id === 'gym' || i.id === 'gym3') ? '<button class="link" data-goto="gym">Log the gym session &rarr;</button>' : ''}
        ${g === 'Move' && phase.id >= 1 ? `
        <form id="walk-form" class="row small">
          <label for="walk-input" class="muted">Other walking today</label>
          <input id="walk-input" type="number" inputmode="numeric" min="0" max="600" step="5" placeholder="min" value="${extraWalk || ''}" />
          <button type="submit">${extraWalk ? 'Update' : 'Add'}</button>
        </form>` : ''}
      </section>`
      )
      .join('')}
    ${renderCountdownMini(key)}
    <p class="muted center">Missed a day? Never miss twice. Just get the next one.</p>`;
}

// ---------- Weight ----------
function renderWeighIn(key) {
  const w = data.weights[key];
  const avg = weekAverage(data.weights, key);
  const ch = weekChange(data.weights, key);
  return `
    <section class="card">
      <h3>Weigh-in</h3>
      <form id="weigh-form" class="row">
        <input id="weigh-input" type="number" inputmode="decimal" step="0.1" min="50" max="800"
          placeholder="Today's weight" value="${typeof w === 'number' ? w : ''}" aria-label="Today's weight in pounds" />
        <button type="submit" class="primary">${typeof w === 'number' ? 'Update' : 'Save'}</button>
      </form>
      ${avg != null ? `<p class="stat"><strong>${avg.toFixed(1)}</strong> lb 7-day average${
        ch != null ? ` <span class="${ch <= 0 ? 'good' : 'warn'}">${ch <= 0 ? '▼' : '▲'} ${Math.abs(ch).toFixed(1)} vs last week</span>` : ''
      }</p>` : '<p class="muted">Your 7-day average shows up after the first weigh-in.</p>'}
    </section>`;
}

function lineChart(points, { label, fmt = (v) => v.toFixed(1), H = 160, pad = 2 }) {
  const vals = points.map((p) => p.v);
  let min = Math.min(...vals) - pad, max = Math.max(...vals) + pad;
  if (max === min) max = min + 1;
  const W = 320, P = 24;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, points.length - 1);
  const y = (v) => H - P - ((v - min) * (H - 2 * P)) / (max - min);
  const pts = points.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(label)}">
    <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="4" fill="currentColor" stroke="var(--card)" stroke-width="2"><title>${esc(p.t)}: ${fmt(p.v)}</title></circle>`).join('')}
    <text x="${P}" y="14" class="axis">${Math.round(max)}</text>
    <text x="${P}" y="${H - 6}" class="axis">${Math.round(min)}</text>
  </svg>`;
}

function renderWeight() {
  const key = today();
  const series = weeklySeries(data.weights, key);
  const entries = Object.entries(data.weights).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  const chart = series.length >= 2
    ? lineChart(series.map((s) => ({ v: s.avg, t: `Week ending ${short(s.weekEnding)}` })), { label: 'Weekly average weight' })
    : '<p class="muted">Weekly averages appear here after your first full week.</p>';
  return `
    ${renderWeighIn(key)}
    <section class="card">
      <h3>Weekly average</h3>
      ${chart}
      ${series.length ? `<table class="table"><thead><tr><th>Week ending</th><th>Average</th><th>Change</th></tr></thead><tbody>
        ${[...series].reverse().map((s, i, arr) => {
          const prev = arr[i + 1];
          const d = prev ? s.avg - prev.avg : null;
          return `<tr><td>${short(s.weekEnding)}</td><td>${s.avg.toFixed(1)}</td><td class="${d == null ? '' : d <= 0 ? 'good' : 'warn'}">${d == null ? '-' : (d > 0 ? '+' : '') + d.toFixed(1)}</td></tr>`;
        }).join('')}</tbody></table>` : ''}
      <p class="muted">Weight often stalls for a few weeks around weeks 6 to 8. The Progress tab shows the other ways it's working.</p>
    </section>
    <section class="card">
      <h3>Recent weigh-ins</h3>
      ${entries.length ? `<ul class="plain">${entries.map(([d, v]) => `<li><span>${fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span>${v.toFixed(1)}</span></li>`).join('')}</ul>` : '<p class="muted">No weigh-ins yet.</p>'}
    </section>`;
}

// ---------- Gym ----------
function renderGym() {
  const key = today();
  const last = lastByMachine(data.sessions.filter((s) => s.date < key));
  const todays = data.sessions.find((s) => s.date === key);
  const recent = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  return `
    <section class="card">
      <h3>Today's session</h3>
      <p class="muted">Last time's numbers are filled in. Match them, or add a little. Machines left without a weight aren't saved.</p>
      <form id="gym-form">
        ${data.machines.map((m, i) => {
          const t = todays && todays.entries.find((e) => e.machine === m);
          const p = t || last[m] || {};
          return `<fieldset class="machine">
            <legend>${esc(m)}${last[m] ? ` <span class="muted">last: ${last[m].sets}×${last[m].reps} @ ${last[m].weight} lb</span>` : ''}</legend>
            <label>Sets <input type="number" inputmode="numeric" name="sets-${i}" min="0" max="10" value="${p.sets ?? 2}"></label>
            <label>Reps <input type="number" inputmode="numeric" name="reps-${i}" min="0" max="50" value="${p.reps ?? 12}"></label>
            <label>Lb <input type="number" inputmode="decimal" name="weight-${i}" min="0" max="1000" step="5" value="${p.weight ?? ''}"></label>
            <label class="skip"><input type="checkbox" name="skip-${i}" ${t || !todays ? '' : 'checked'}> Skip</label>
          </fieldset>`;
        }).join('')}
        <button type="submit" class="primary wide">${todays ? 'Update session' : 'Save session'}</button>
      </form>
    </section>
    <section class="card">
      <h3>Machines</h3>
      <form id="machine-form" class="row">
        <input id="machine-input" placeholder="Add a machine" aria-label="Machine name" />
        <button type="submit">Add</button>
      </form>
      <ul class="plain">${data.machines.map((m, i) => `<li><span>${esc(m)}</span><button class="link" data-remove-machine="${i}" aria-label="Remove ${esc(m)}">Remove</button></li>`).join('')}</ul>
    </section>
    <section class="card">
      <h3>History</h3>
      ${recent.length ? recent.map((s) => `<details><summary>${fmtDate(s.date, { weekday: 'short', month: 'short', day: 'numeric' })} · ${s.entries.length} machine${s.entries.length === 1 ? "" : "s"}</summary>
        <ul class="plain">${s.entries.map((e) => `<li><span>${esc(e.machine)}</span><span>${e.sets}×${e.reps} @ ${e.weight || 0} lb</span></li>`).join('')}</ul></details>`).join('') : '<p class="muted">No sessions yet.</p>'}
    </section>`;
}

// ---------- Weekly check-in ----------
function weekSummary(sun) {
  const mon = addDays(sun, -6);
  let req = 0, done = 0, walkMin = 0, weighIns = 0;
  for (let d = mon; d <= sun; d = addDays(d, 1)) {
    for (const it of itemsAt(d)) if (!it.optional) { req++; if (isDone(d, it.id)) done++; }
    walkMin += walkMinutesOn(d);
    if (typeof data.weights[d] === 'number') weighIns++;
  }
  const sessions = data.sessions.filter((s) => s.date >= mon && s.date <= sun).length;
  return { completion: req ? done / req : 0, req, done, walkMin, weighIns, sessions, weightChange: weekChange(data.weights, sun) };
}

function readinessFacts(key) {
  let gymDone = 0, gymPlanned = 0, walkDone = 0, walkPlanned = 0;
  for (let d = addDays(key, -27); d <= key; d = addDays(d, 1)) {
    for (const it of itemsFor(pd(d))) {
      if (it.id === 'gym') { gymPlanned++; if (isDone(d, 'gym')) gymDone++; }
      if (it.id === 'walk1' || it.id === 'walk2') { walkPlanned++; if (isDone(d, it.id)) walkDone++; }
    }
  }
  const gymPerWeek = [3, 2, 1, 0].map((w) => {
    const end = addDays(key, -7 * w), start = addDays(end, -6);
    return data.sessions.filter((s) => s.date >= start && s.date <= end).length;
  });
  let weighIns7 = 0;
  for (let i = 0; i < 7; i++) if (typeof data.weights[addDays(key, -i)] === 'number') weighIns7++;
  const now = weekAverage(data.weights, key), then = weekAverage(data.weights, addDays(key, -28));
  return {
    weighIns7, gymDone, gymPlanned, walkDone, walkPlanned, gymPerWeek,
    liftsUp: liftsMovingUp(data.sessions, key),
    weight4w: now != null && then != null ? now - then : null,
    busyWeekHeld: Object.values(data.checkins).some((c) => c.busy >= 4 && c.completion >= 0.6),
  };
}

function phaseChangeWithin(sun, fromDay, toDay) {
  const cur = phaseAt(sun);
  for (let i = fromDay; i <= toDay; i++) {
    const p = phaseAt(addDays(sun, i));
    if (p && cur && p.id !== cur.id) return true;
  }
  return false;
}

function initCheckin() {
  const sun = checkinSunday(today());
  const prev = data.checkins[sun];
  ci = { sun, energy: prev?.energy ?? null, busy: prev?.busy ?? null, slipped: new Set(prev?.slipped || []), note: prev?.note || '', result: null, extra: prev?.extra || null };
}

function startCheckin() {
  initCheckin();
  go('checkin');
}

function computeCheckin() {
  const sun = ci.sun;
  const phase = phaseAt(sun);
  const week = weekSummary(sun);
  const readiness = phaseReady(phase ? phase.id : 0, readinessFacts(sun));
  const changeSoon = phaseChangeWithin(sun, 1, 7);
  const suggestion = suggestCheckin({
    energy: ci.energy, busy: ci.busy, completion: week.completion, ready: readiness.ready,
    changeSoon, changeAfter: !changeSoon && phaseChangeWithin(sun, 8, 14), lastPhase: !phase || phase.id === PHASES.at(-1).id,
  });
  ci.result = { week, readiness, suggestion, changeSoon, phase };
}

function applyCheckin(action) {
  const { sun, result } = ci;
  const next = addDays(sun, 1);
  if (action === 'extra' && !ci.extra) { flash = 'Pick one extra first, or choose another option.'; render(); return; }
  // Undo anything an earlier version of this check-in set up.
  data.shifts = data.shifts.filter((s) => s.by !== sun);
  delete data.weekMode[next];
  delete data.extras[next];

  if (action === 'ease') {
    data.weekMode[next] = 'ease';
    if (result.changeSoon) data.shifts.push({ from: next, days: 7, by: sun });
  } else if (action === 'delay') {
    data.shifts.push({ from: next, days: 7, by: sun });
  } else if (action === 'early') {
    data.shifts.push({ from: next, days: -7, by: sun });
  } else if (action === 'extra') {
    data.extras[next] = ci.extra;
  }
  data.checkins[sun] = {
    energy: ci.energy, busy: ci.busy, slipped: [...ci.slipped], note: ci.note.trim(),
    completion: result.week.completion, suggestion: result.suggestion.kind, applied: action || 'keep',
    extra: action === 'extra' ? ci.extra : undefined, doneOn: today(),
  };
  const msgs = {
    ease: 'Next week is a lighter one. Doing the small version still counts.',
    delay: 'This phase gets one more week. No rush.',
    early: 'The next phase starts Monday. Nice work.',
    extra: `Next week's extra is on your Today list: ${ci.extra}.`,
    keep: 'Same plan next week. Steady is good.',
  };
  flash = `Check-in saved. ${msgs[action || 'keep']}`;
  ci = null;
  tab = 'today';
  commit();
  window.scrollTo(0, 0);
}

function scale(name, labels, value) {
  return `<div class="scale" role="group" aria-label="${name}">${labels.map((l, i) =>
    `<button type="button" data-ci-${name}="${i + 1}" aria-pressed="${value === i + 1}" class="${value === i + 1 ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}

function renderCheckin() {
  if (!ci) initCheckin();
  const { sun } = ci;
  if (!ci.result) {
    return `
      <section class="card hero">
        <p class="eyebrow">Weekly check-in</p>
        <h2>Week of ${short(addDays(sun, -6))} to ${short(sun)}</h2>
        <p class="muted">Honest answers get better suggestions. There are no wrong ones.</p>
      </section>
      <section class="card">
        <h3>1. How was your energy?</h3>
        ${scale('energy', ['Drained', 'Low', 'OK', 'Good', 'Great'], ci.energy)}
      </section>
      <section class="card">
        <h3>2. How busy was the week?</h3>
        ${scale('busy', ['Quiet', 'Light', 'Normal', 'Busy', 'Slammed'], ci.busy)}
      </section>
      <section class="card">
        <h3>3. What slipped? <span class="muted">(pick any)</span></h3>
        <div class="chips">${SLIPPED.map((s) => `<button type="button" data-ci-slip="${s.id}" aria-pressed="${ci.slipped.has(s.id)}" class="${ci.slipped.has(s.id) ? 'on' : ''}">${s.label}</button>`).join('')}</div>
        <label class="muted block" for="ci-note">Anything else? <span>(optional)</span></label>
        <textarea id="ci-note" rows="2" placeholder="Travel, sick, big work deadline...">${esc(ci.note)}</textarea>
      </section>
      <button class="primary wide" data-checkin="go" ${ci.energy && ci.busy ? '' : 'disabled'}>See my suggestion</button>
      <button class="link wide" data-goto="today">Cancel</button>`;
  }
  const { week, readiness, suggestion, phase } = ci.result;
  const wc = week.weightChange;
  const alts = [
    suggestion.action !== 'ease' && { action: 'ease', label: 'Make next week lighter' },
    suggestion.action !== null && { action: 'keep', label: 'Keep next week the same' },
    suggestion.action !== 'extra' && suggestion.kind !== 'ease' && { action: 'extra-pick', label: 'Add one extra instead' },
  ].filter(Boolean);
  const showExtras = suggestion.action === 'extra' || ci.pickExtra;
  return `
    <section class="card">
      <h3>Your week</h3>
      <div class="tiles">
        <div><strong>${Math.round(week.completion * 100)}%</strong><span>of the plan done</span></div>
        <div><strong>${week.sessions}</strong><span>gym session${week.sessions === 1 ? '' : 's'}</span></div>
        <div><strong>${week.walkMin}</strong><span>walking minutes</span></div>
        <div><strong>${wc == null ? '-' : (wc > 0 ? '+' : '') + wc.toFixed(1)}</strong><span>lb weekly average</span></div>
      </div>
      ${phase ? `<p class="muted"><strong>Phase ${phase.id} goal:</strong> ${esc(readiness.reason)}</p>` : ''}
    </section>
    <section class="card suggestion ${suggestion.kind}">
      <p class="eyebrow">Suggestion</p>
      <h2>${esc(suggestion.title)}</h2>
      <p>${esc(suggestion.detail)}</p>
      ${showExtras ? `<div class="chips stack">${EXTRAS.map((x) => `<button type="button" data-ci-extra="${esc(x)}" aria-pressed="${ci.extra === x}" class="${ci.extra === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>` : ''}
      <button class="primary wide" data-ci-apply="${showExtras ? 'extra' : suggestion.action || 'keep'}">${showExtras ? 'Add this extra' : 'Sounds right'}</button>
      ${alts.filter((a) => !(showExtras && a.action === 'extra-pick')).map((a) => `<button class="wide" data-ci-apply="${a.action}">${a.label}</button>`).join('')}
    </section>
    <button class="link wide" data-checkin="back">&larr; Change my answers</button>`;
}

// ---------- Progress ----------
function barChart(bars, label) {
  const W = 320, H = 150, P = 20, gap = 4;
  const max = Math.max(30, ...bars.map((b) => b.v));
  const bw = (W - 2 * P - gap * (bars.length - 1)) / bars.length;
  const y = (v) => ((H - 2 * P) * v) / max;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(label)}">
    <line x1="${P}" x2="${W - P}" y1="${H - P}" y2="${H - P}" class="base" />
    ${bars.map((b, i) => {
      const h = y(b.v), x = P + i * (bw + gap);
      const r = Math.min(4, h / 2, bw / 2);
      const top = H - P - h;
      const path = h > 0 ? `M${x},${H - P} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - P} Z` : '';
      return `<g><title>${esc(b.t)}: ${b.v} min</title>
        <rect x="${x}" y="${P}" width="${bw}" height="${H - 2 * P}" fill="transparent" />
        ${path ? `<path d="${path}" fill="currentColor" opacity="${b.current ? 1 : 0.75}" />` : ''}
        <text x="${x + bw / 2}" y="${H - 5}" class="axis" text-anchor="middle">${esc(b.label)}</text>
        ${b.current || i === bars.length - 2 ? `<text x="${x + bw / 2}" y="${top - 4}" class="val" text-anchor="middle">${b.v}</text>` : ''}
      </g>`;
    }).join('')}
  </svg>`;
}

function renderMilestone(key) {
  const m = data.milestone;
  if (!m) {
    return `
      <section class="card prompt">
        <p class="eyebrow">Countdown</p>
        <h3>What are you working toward?</h3>
        <p class="muted">Pick a date that matters to you and give it a name. Then add a few things you want to be able to do by then, each with a small reward you choose now.</p>
        <form id="milestone-form" class="stack-form">
          <label>Date <input type="date" name="date" required min="${key}"></label>
          <label>Name it <input name="label" maxlength="40" placeholder="e.g. The big day" required></label>
          <button type="submit" class="primary">Start the countdown</button>
        </form>
      </section>`;
  }
  const c = countdown(m, key);
  return `
    <section class="card countdown">
      <p class="eyebrow">${esc(m.label)} · ${fmtDate(m.date, { month: 'long', day: 'numeric', year: 'numeric' })}</p>
      <h2><strong>${Math.max(0, c.days)}</strong> day${c.days === 1 ? '' : 's'} to go</h2>
      ${c.total ? `<div class="progress" role="progressbar" aria-valuenow="${c.done}" aria-valuemax="${c.total}"><span style="width:${(100 * c.done) / c.total}%"></span></div>
      <p class="muted">${c.done} of ${c.total} goals done</p>` : '<p class="muted">Add a goal below to start working toward it.</p>'}
      ${(m.goals || []).map((g) => `
        <div class="goal">
          <button class="check ${g.done ? 'done' : ''}" data-goal="${g.id}" aria-pressed="${!!g.done}">
            <span class="box" aria-hidden="true"></span>
            <span>${esc(g.text)}${g.reward ? `<br><em>${g.done ? 'Reward earned' : 'Reward'}: ${esc(g.reward)}</em>` : ''}${g.done ? `<br><em>Done ${short(g.done)}</em>` : ''}</span>
          </button>
          <button class="link" data-remove-goal="${g.id}" aria-label="Remove goal">Remove</button>
        </div>`).join('')}
      <details ${m.goals && m.goals.length ? '' : 'open'}>
        <summary>Add a goal</summary>
        <form id="goal-form" class="stack-form">
          <label>I want to be able to... <input id="goal-text" name="text" maxlength="80" required placeholder="Walk 30 minutes without stopping"></label>
          <div class="chips">${GOAL_IDEAS.map((g) => `<button type="button" data-goal-idea="${esc(g)}">${esc(g)}</button>`).join('')}</div>
          <label>My reward when I get there <input name="reward" maxlength="60" placeholder="New headphones, a nice dinner out..."></label>
          <button type="submit" class="primary">Add goal</button>
        </form>
      </details>
      <details>
        <summary>Change the date or name</summary>
        <form id="milestone-form" class="stack-form">
          <label>Date <input type="date" name="date" required value="${m.date}"></label>
          <label>Name it <input name="label" maxlength="40" required value="${esc(m.label)}"></label>
          <button type="submit">Save</button>
        </form>
      </details>
    </section>`;
}

function renderProgress() {
  const key = today();
  // Walking minutes, last 8 weeks.
  const thisMon = mondayOf(key);
  const bars = [];
  for (let w = 7; w >= 0; w--) {
    const mon = addDays(thisMon, -7 * w);
    let v = 0;
    for (let d = mon, i = 0; i < 7 && d <= key; d = addDays(d, 1), i++) v += walkMinutesOn(d);
    bars.push({ v, label: short(mon).replace(/ /, '\u00a0'), t: `Week of ${short(mon)}`, current: w === 0 });
  }
  let totalWalk = 0;
  for (let d = PLAN_START; d <= key; d = addDays(d, 1)) totalWalk += walkMinutesOn(d);

  const lifts = liftSeries(data.sessions.filter((s) => s.date <= key));
  const liftRows = Object.entries(lifts).map(([m, pts]) => ({ m, pts, gain: pts.at(-1).weight - pts[0].weight }));
  const best = liftRows.reduce((b, r) => (r.gain > (b ? b.gain : 0) ? r : b), null);
  const meas = measureChanges(data.measurements);
  const measDates = Object.keys(data.measurements).sort();
  const lastMeasure = measDates.at(-1);
  const measureDue = !lastMeasure || daysBetween(lastMeasure, key) >= 28;
  const todaysMeasure = data.measurements[key] || {};
  const checkins = Object.entries(data.checkins).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  const appliedLabel = { ease: 'Eased off', delay: 'Held the phase', early: 'Moved up early', extra: 'Added an extra', keep: 'Held steady' };

  return `
    ${renderMilestone(key)}
    <section class="card">
      <h3>Since you started</h3>
      <div class="tiles">
        <div><strong>${data.sessions.filter((s) => s.date <= key).length}</strong><span>gym sessions</span></div>
        <div><strong>${totalWalk}</strong><span>walking minutes</span></div>
        <div><strong>${best ? `+${best.gain}` : '-'}</strong><span>${best ? `lb on ${esc(best.m.toLowerCase())}` : 'lb best lift gain'}</span></div>
        <div><strong>${meas.waist && meas.waist.count > 1 ? (meas.waist.change > 0 ? '+' : '') + meas.waist.change.toFixed(1) : '-'}</strong><span>in waist</span></div>
      </div>
      <p class="muted">The scale is only one way to see progress. These count too.</p>
    </section>
    <section class="card">
      <h3>Walking minutes per week</h3>
      ${barChart(bars, 'Walking minutes per week, last 8 weeks')}
      <p class="muted">Counts checked walks and longer sessions, plus any other walking you add on Today.</p>
    </section>
    <section class="card">
      <h3>Lifts</h3>
      ${liftRows.length ? liftRows.map((r) => `
        <div class="lift">
          <div class="lift-head"><strong>${esc(r.m)}</strong><span>${r.pts[0].weight} &rarr; ${r.pts.at(-1).weight} lb ${r.gain > 0 ? `<span class="good">+${r.gain}</span>` : ''}</span></div>
          ${r.pts.length >= 2 ? lineChart(r.pts.map((p) => ({ v: p.weight, t: `${short(p.date)}, ${p.sets}×${p.reps}` })), { label: `${r.m} weight over time`, fmt: (v) => `${v} lb`, H: 90, pad: 5 }) : '<p class="muted">The chart starts after a second session.</p>'}
        </div>`).join('') : '<p class="muted">Log a gym session and your lifts show up here.</p>'}
    </section>
    <section class="card">
      <h3>Measurements</h3>
      ${measureDue ? `<p class="eyebrow">${lastMeasure ? 'Time for your monthly measure' : 'Take a starting measure'}</p>` : `<p class="muted">Last measured ${short(lastMeasure)}. Next one around ${short(addDays(lastMeasure, 28))}.</p>`}
      <p class="muted">Once a month, same time of day, with a soft tape. Inches.</p>
      <form id="measure-form">
        <div class="measure-grid">
          ${MEASURES.map((mm) => `<label>${mm.label}<input type="number" inputmode="decimal" step="0.25" min="0" max="120" name="${mm.id}" value="${todaysMeasure[mm.id] ?? ''}"></label>`).join('')}
        </div>
        <label class="inline"><input type="checkbox" name="photo" ${todaysMeasure.photo ? 'checked' : ''}> Took a progress photo (it stays in your phone's photos)</label>
        <button type="submit" class="primary wide">${data.measurements[key] ? 'Update today' : 'Save today'}</button>
      </form>
      ${Object.keys(meas).length ? `<table class="table"><thead><tr><th></th><th>First</th><th>Latest</th><th>Change</th></tr></thead><tbody>
        ${MEASURES.filter((mm) => meas[mm.id]).map((mm) => { const x = meas[mm.id]; return `<tr><td>${mm.label}</td><td>${x.first}</td><td>${x.latest}</td><td class="${x.change < 0 ? 'good' : ''}">${x.count > 1 ? (x.change > 0 ? '+' : '') + x.change.toFixed(2).replace(/\.?0+$/, '') : '-'}</td></tr>`; }).join('')}
      </tbody></table>` : ''}
      ${measDates.some((d) => data.measurements[d].photo) ? `<p class="muted">Photos taken: ${measDates.filter((d) => data.measurements[d].photo).map(short).join(', ')}</p>` : ''}
    </section>
    <section class="card">
      <h3>Weekly check-ins</h3>
      ${checkins.length ? `<ul class="plain">${checkins.map(([d, c]) => `<li><span>Week ending ${short(d)}</span><span>${Math.round(c.completion * 100)}% · ${appliedLabel[c.applied] || ''}</span></li>`).join('')}</ul>` : '<p class="muted">Your first check-in is on Sunday, January 3.</p>'}
      ${key >= addDays(PLAN_START, 6) ? `<button class="link" data-checkin="start">${data.checkins[checkinSunday(key)] ? 'Redo' : 'Do'} the check-in for the week ending ${short(checkinSunday(key))} &rarr;</button>` : ''}
    </section>`;
}

// ---------- Plan ----------
function renderPlan() {
  const cur = phaseAt(today());
  const dates = phaseDates();
  const support = 'Notification' in window && 'serviceWorker' in navigator;
  const perm = support ? Notification.permission : 'unsupported';
  return `
    ${PHASES.map((p) => `
      <section class="card ${cur && cur.id === p.id ? 'current' : ''}">
        <p class="eyebrow">${short(dates[p.id].start)} to ${short(dates[p.id].end)}${cur && cur.id === p.id ? ' · now' : ''}</p>
        <h3>Phase ${p.id}: ${esc(p.name)}</h3>
        <p><strong>Move:</strong> ${esc(p.exercise)}</p>
        <p><strong>Food:</strong> ${esc(p.food)}</p>
        <p class="muted"><strong>Ready to move on when:</strong> ${esc(p.moveOn)}</p>
      </section>`).join('')}
    <section class="card">
      <h3>Nudges</h3>
      <p class="muted">If nothing gets logged for ${QUIET_DAYS} days, the app shows a friendly welcome-back note. With nudges on, your phone can also get a short notification asking you to just log your weight.</p>
      ${data.nudges && perm === 'granted'
        ? `<p><strong>Nudges are on.</strong></p><button id="nudge-off">Turn off</button>`
        : `<button id="nudge-on" class="primary">Turn on nudges</button>`}
      ${perm === 'denied' ? '<p class="muted">Notifications are blocked for this site. Allow them in Chrome\'s site settings, then try again.</p>' : ''}
      ${nudgeNote ? `<p class="muted">${esc(nudgeNote)}</p>` : ''}
    </section>
    <section class="card">
      <h3>Backup</h3>
      <p class="muted">Everything is stored only on this phone. Save a backup now and then.</p>
      <div class="row">
        <button id="export">Download backup</button>
        <label class="button">Restore<input id="import" type="file" accept="application/json" hidden></label>
      </div>
    </section>`;
}

// ---------- Nudges ----------
// The service worker can't read localStorage, so the app leaves the last log date in a small cache
// entry. A periodic background sync (Chrome on Android, installed app) checks it about twice a day.
async function syncMeta() {
  if (!('caches' in window)) return;
  try {
    const c = await caches.open('ft-meta');
    await c.put('meta.json', new Response(JSON.stringify({ last: lastActivity(data), nudges: !!data.nudges })));
  } catch { /* storage unavailable, the in-app note still works */ }
}

async function registerNudges() {
  const reg = await navigator.serviceWorker.ready;
  if (!('periodicSync' in reg)) return 'This browser can\'t check in the background, so you\'ll see the welcome-back note when you open the app instead.';
  try {
    await reg.periodicSync.register('quiet-check', { minInterval: 12 * 60 * 60 * 1000 });
    return 'Chrome checks about twice a day while the app is installed. How often is up to Chrome.';
  } catch {
    return 'Add the app to your home screen (Chrome menu, Add to Home screen) so Chrome can check in the background, then turn nudges on again.';
  }
}

async function enableNudges() {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || location.protocol !== 'https:') {
    nudgeNote = 'Notifications need the hosted app in Chrome. You\'ll still see the welcome-back note in the app.';
    render();
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { nudgeNote = ''; render(); return; }
  data.nudges = true;
  nudgeNote = await registerNudges();
  commit();
}

async function disableNudges() {
  data.nudges = false;
  nudgeNote = '';
  try {
    const reg = await navigator.serviceWorker.ready;
    if ('periodicSync' in reg) await reg.periodicSync.unregister('quiet-check');
  } catch { /* nothing to undo */ }
  commit();
}

// ---------- Shell ----------
const VIEWS = { today: renderToday, weight: renderWeight, gym: renderGym, progress: renderProgress, plan: renderPlan, checkin: renderCheckin };

function render() {
  const msg = flash;
  flash = '';
  $('#view').innerHTML = (msg ? `<div class="flash" role="status">${esc(msg)}</div>` : '') + VIEWS[tab]();
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
}

function toggleGoal(id) {
  const g = data.milestone.goals.find((x) => x.id === id);
  if (!g) return;
  g.done = g.done ? null : today();
  if (g.done) flash = g.reward ? `Goal reached! You earned your reward: ${g.reward}. Go enjoy it.` : 'Goal reached! That one counts.';
  commit();
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) { if (d.tab !== 'checkin') ci = null; go(d.tab); }
  else if (d.goto) go(d.goto);
  else if (d.check) toggle(today(), d.check);
  else if (d.checkin === 'start') startCheckin();
  else if (d.checkin === 'go') { computeCheckin(); render(); window.scrollTo(0, 0); }
  else if (d.checkin === 'back') { ci.result = null; ci.pickExtra = false; render(); }
  else if (d.ciEnergy) { ci.energy = Number(d.ciEnergy); render(); }
  else if (d.ciBusy) { ci.busy = Number(d.ciBusy); render(); }
  else if (d.ciSlip) { ci.slipped.has(d.ciSlip) ? ci.slipped.delete(d.ciSlip) : ci.slipped.add(d.ciSlip); render(); }
  else if (d.ciExtra) { ci.extra = d.ciExtra; render(); }
  else if (d.ciApply === 'extra-pick') { ci.pickExtra = true; render(); }
  else if (d.ciApply) applyCheckin(d.ciApply === 'keep' ? null : d.ciApply);
  else if (d.goal) toggleGoal(d.goal);
  else if (d.removeGoal) {
    if (confirm('Remove this goal?')) { data.milestone.goals = data.milestone.goals.filter((g) => g.id !== d.removeGoal); commit(); }
  } else if (d.goalIdea) { const input = $('#goal-text'); input.value = d.goalIdea; input.focus(); }
  else if (d.removeMachine) {
    const i = Number(d.removeMachine);
    if (confirm(`Remove ${data.machines[i]} from the list? Past sessions stay.`)) { data.machines.splice(i, 1); commit(); }
  } else if (t.id === 'nudge-on') enableNudges();
  else if (t.id === 'nudge-off') disableNudges();
  else if (t.id === 'export') {
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `fitness-backup-${today()}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'ci-note' && ci) ci.note = e.target.value;
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const fd = new FormData(f);
  if (f.id === 'weigh-form') {
    const v = parseFloat($('#weigh-input').value);
    if (!Number.isNaN(v) && v > 0) { data.weights[today()] = Math.round(v * 10) / 10; commit(); }
  } else if (f.id === 'walk-form') {
    const v = Math.max(0, Math.round(Number($('#walk-input').value) || 0));
    if (v) data.walkExtra[today()] = v; else delete data.walkExtra[today()];
    commit();
  } else if (f.id === 'machine-form') {
    const v = $('#machine-input').value.trim();
    if (v && !data.machines.includes(v)) { data.machines.push(v); commit(); }
  } else if (f.id === 'milestone-form') {
    const date = String(fd.get('date') || ''), label = String(fd.get('label') || '').trim();
    if (!date || !label) return;
    data.milestone = { goals: [], ...(data.milestone || {}), date, label };
    commit();
  } else if (f.id === 'goal-form') {
    const text = String(fd.get('text') || '').trim();
    if (!text) return;
    data.milestone.goals = data.milestone.goals || [];
    data.milestone.goals.push({ id: Date.now().toString(36), text, reward: String(fd.get('reward') || '').trim(), done: null });
    commit();
  } else if (f.id === 'measure-form') {
    const entry = {};
    for (const { id } of MEASURES) { const v = parseFloat(fd.get(id)); if (v > 0) entry[id] = v; }
    if (fd.get('photo') === 'on') entry.photo = true;
    if (Object.keys(entry).length) data.measurements[today()] = entry; else delete data.measurements[today()];
    flash = Object.keys(entry).length ? 'Measurements saved.' : '';
    commit();
  } else if (f.id === 'gym-form') {
    const entries = data.machines.map((m, i) => ({
      machine: m,
      sets: Number(fd.get(`sets-${i}`)) || 0,
      reps: Number(fd.get(`reps-${i}`)) || 0,
      weight: Number(fd.get(`weight-${i}`)) || 0,
      blank: String(fd.get(`weight-${i}`) ?? '').trim() === '',
      skip: fd.get(`skip-${i}`) === 'on',
    })).filter((e) => !e.skip && !e.blank && e.sets > 0).map(({ blank, skip, ...rest }) => rest);
    const key = today();
    data.sessions = data.sessions.filter((s) => s.date !== key);
    if (entries.length) data.sessions.push({ date: key, entries });
    tab = 'today';
    commit();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.id !== 'import' || !e.target.files[0]) return;
  try {
    const next = importJson(await e.target.files[0].text());
    if (confirm('Replace the data on this phone with the backup?')) { data = next; commit(); }
  } catch (err) {
    alert(err.message);
  }
});

render();
syncMeta();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').then(() => {
    if (data.nudges && 'Notification' in window && Notification.permission === 'granted') registerNudges();
  });
}
