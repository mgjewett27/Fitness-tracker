// Offline support: serve the app shell from cache, update it in the background.
const CACHE = 'ft-v3';
const META = 'ft-meta'; // written by the app: { last: 'YYYY-MM-DD', nudges: bool }
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg',
  'js/app.js', 'js/plan.js', 'js/stats.js', 'js/store.js', 'js/engage.js', 'js/food.js'];
const QUIET_DAYS = 3;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== META).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { cacheName: CACHE }).then((cached) => {
      const network = fetch(e.request).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});

// ---------- Gentle nudge after quiet days ----------
// Chrome on Android fires periodic sync for installed apps, roughly every 12+ hours (Chrome decides).
function localKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysSince(key) {
  const [y, m, d] = key.split('-').map(Number);
  const now = new Date();
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
}

async function quietCheck() {
  const c = await caches.open(META);
  const res = await c.match('meta.json');
  if (!res) return;
  const meta = await res.json();
  if (!meta.nudges || !meta.last || daysSince(meta.last) < QUIET_DAYS) return;
  // At most one nudge every 2 days.
  const lastNudge = await c.match('last-nudge');
  if (lastNudge && daysSince(await lastNudge.text()) < 2) return;
  const open = await self.clients.matchAll({ type: 'window' });
  if (open.some((w) => w.visibilityState === 'visible')) return;
  await self.registration.showNotification('Quick one', {
    body: 'Just log your weight today. That\u2019s all it takes to be back on track.',
    icon: 'icon.svg',
    tag: 'quiet-nudge',
  });
  await c.put('last-nudge', new Response(localKey(new Date())));
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'quiet-check') e.waitUntil(quietCheck());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((wins) => (wins[0] ? wins[0].focus() : self.clients.openWindow('./')))
  );
});
