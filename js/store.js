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
  return { checks: {}, weights: {}, sessions: [], machines: [...DEFAULT_MACHINES] };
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
