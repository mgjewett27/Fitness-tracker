import { PHASES, PLAN_START, phaseFor, itemsFor, toKey, addDays, daysBetween, fromKey } from './plan.js';
import { weekAverage, weekChange, weeklySeries, lastByMachine, neverMissTwiceStreak } from './stats.js';
import { load, save, exportJson, importJson } from './store.js';

let data = load();
let tab = 'today';
const $ = (sel) => document.querySelector(sel);

function today() {
  const override = new URLSearchParams(location.search).get('date'); // for testing
  return override || toKey(new Date());
}

function fmtDate(key, opts = { weekday: 'long', month: 'long', day: 'numeric' }) {
  return fromKey(key).toLocaleDateString(undefined, opts);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function commit() {
  save(data);
  render();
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
  for (let d = PHASES[1].start; d <= key; d = addDays(d, 1)) {
    if (itemsFor(d).some((i) => i.id === 'gym')) days.push(d);
  }
  const done = new Set();
  for (const d of days) if (isDone(d, 'gym')) done.add(d);
  // Today's session doesn't count as missed until the day is over.
  if (days.length && days[days.length - 1] === key && !done.has(key)) days.pop();
  return neverMissTwiceStreak(days, done);
}

function renderToday() {
  const key = today();
  const phase = phaseFor(key);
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
        </ul>
      </section>
      ${renderWeighIn(key)}`;
  }
  const items = itemsFor(key);
  const groups = {};
  for (const it of items) (groups[it.group] = groups[it.group] || []).push(it);
  const required = items.filter((i) => !i.optional);
  const doneCount = required.filter((i) => isDone(key, i.id)).length;
  const streak = gymStreak(key);

  return `
    <section class="card hero">
      <p class="eyebrow">Phase ${phase.id}: ${esc(phase.name)}</p>
      <h2>${fmtDate(key)}</h2>
      <div class="progress" role="progressbar" aria-valuenow="${doneCount}" aria-valuemax="${required.length}">
        <span style="width:${required.length ? (100 * doneCount) / required.length : 0}%"></span>
      </div>
      <p class="muted">${doneCount} of ${required.length} done${phase.id >= 1 ? ` · Gym streak: ${streak}` : ''}</p>
    </section>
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
      </section>`
      )
      .join('')}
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

function renderWeight() {
  const key = today();
  const series = weeklySeries(data.weights, key);
  const entries = Object.entries(data.weights).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  let chart = '<p class="muted">Weekly averages appear here after your first full week.</p>';
  if (series.length >= 2) {
    const vals = series.map((s) => s.avg);
    const min = Math.min(...vals) - 2, max = Math.max(...vals) + 2;
    const W = 320, H = 160, P = 24;
    const x = (i) => P + (i * (W - 2 * P)) / (series.length - 1);
    const y = (v) => H - P - ((v - min) * (H - 2 * P)) / (max - min);
    const pts = series.map((s, i) => `${x(i).toFixed(1)},${y(s.avg).toFixed(1)}`).join(' ');
    chart = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Weekly average weight">
      <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
      ${series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.avg)}" r="3.5" fill="currentColor"><title>${s.weekEnding}: ${s.avg.toFixed(1)}</title></circle>`).join('')}
      <text x="${P}" y="14" class="axis">${max.toFixed(0)}</text>
      <text x="${P}" y="${H - 6}" class="axis">${min.toFixed(0)}</text>
    </svg>`;
  }
  return `
    ${renderWeighIn(key)}
    <section class="card">
      <h3>Weekly average</h3>
      ${chart}
      ${series.length ? `<table class="table"><thead><tr><th>Week ending</th><th>Average</th><th>Change</th></tr></thead><tbody>
        ${[...series].reverse().map((s, i, arr) => {
          const prev = arr[i + 1];
          const d = prev ? s.avg - prev.avg : null;
          return `<tr><td>${fmtDate(s.weekEnding, { month: 'short', day: 'numeric' })}</td><td>${s.avg.toFixed(1)}</td><td class="${d == null ? '' : d <= 0 ? 'good' : 'warn'}">${d == null ? '-' : (d > 0 ? '+' : '') + d.toFixed(1)}</td></tr>`;
        }).join('')}</tbody></table>` : ''}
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

// ---------- Plan ----------
function renderPlan() {
  const cur = phaseFor(today());
  return `
    ${PHASES.map((p) => `
      <section class="card ${cur && cur.id === p.id ? 'current' : ''}">
        <p class="eyebrow">${fmtDate(p.start, { month: 'short', day: 'numeric' })} to ${fmtDate(p.end, { month: 'short', day: 'numeric' })}${cur && cur.id === p.id ? ' · now' : ''}</p>
        <h3>Phase ${p.id}: ${esc(p.name)}</h3>
        <p><strong>Move:</strong> ${esc(p.exercise)}</p>
        <p><strong>Food:</strong> ${esc(p.food)}</p>
        <p class="muted"><strong>Ready to move on when:</strong> ${esc(p.moveOn)}</p>
      </section>`).join('')}
    <section class="card">
      <h3>Backup</h3>
      <p class="muted">Everything is stored only on this phone. Save a backup now and then.</p>
      <div class="row">
        <button id="export">Download backup</button>
        <label class="button">Restore<input id="import" type="file" accept="application/json" hidden></label>
      </div>
    </section>`;
}

// ---------- Shell ----------
const VIEWS = { today: renderToday, weight: renderWeight, gym: renderGym, plan: renderPlan };

function render() {
  $('#view').innerHTML = VIEWS[tab]();
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); window.scrollTo(0, 0); }
  else if (t.dataset.goto) { tab = t.dataset.goto; render(); window.scrollTo(0, 0); }
  else if (t.dataset.check) toggle(today(), t.dataset.check);
  else if (t.dataset.removeMachine) {
    const i = Number(t.dataset.removeMachine);
    if (confirm(`Remove ${data.machines[i]} from the list? Past sessions stay.`)) { data.machines.splice(i, 1); commit(); }
  } else if (t.id === 'export') {
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `fitness-backup-${today()}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  }
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'weigh-form') {
    const v = parseFloat($('#weigh-input').value);
    if (!Number.isNaN(v) && v > 0) { data.weights[today()] = Math.round(v * 10) / 10; commit(); }
  } else if (f.id === 'machine-form') {
    const v = $('#machine-input').value.trim();
    if (v && !data.machines.includes(v)) { data.machines.push(v); commit(); }
  } else if (f.id === 'gym-form') {
    const fd = new FormData(f);
    const entries = data.machines.map((m, i) => ({
      machine: m,
      sets: Number(fd.get(`sets-${i}`)) || 0,
      reps: Number(fd.get(`reps-${i}`)) || 0,
      weight: Number(fd.get(`weight-${i}`)) || 0,
      blank: String(fd.get(`weight-${i}`) ?? '').trim() === '',
      skip: fd.get(`skip-${i}`) === 'on',
    })).filter((e) => !e.skip && !e.blank && e.sets > 0).map(({ blank, ...rest }) => rest).map(({ skip, ...rest }) => rest);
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

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js');
}
