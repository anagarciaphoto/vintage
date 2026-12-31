// Ana's Retro Desktop offline helper. It keeps the last copy of the page so the games open without a connection.
// With a connection, the newest page always comes first, so there is nothing to change here when index.html is updated.
const NAME = 'sawgrass-1', FONT = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400;600&display=swap';
const HOME = new URL('./', self.location).href;
const FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(NAME);
    await c.add(new Request(HOME, { cache: 'no-cache' }));
    // The rest is worth having, but the games run without it.
    await Promise.allSettled(FILES.map(f => c.add(f)));
    try {
      const r = await fetch(FONT);
      if (r.ok) {
        const css = await r.clone().text();
        await c.put(FONT, r);
        await Promise.allSettled([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => c.add(m[1])));
      }
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('sawgrass-') && k !== NAME) await caches.delete(k);
    await self.clients.claim();
  })());
});

// The page: ask the network first, and fall back to the kept copy if it fails or is slow.
async function page() {
  const c = await caches.open(NAME), kept = await c.match(HOME);
  // If this address ever forwards to a new one, the kept page stays up and offers to move everything across.
  const net = fetch(HOME, { cache: 'no-cache', redirect: 'manual' }).then(async r => {
    if (r.type === 'opaqueredirect') return kept || r;
    if (r.ok) await c.put(HOME, r.clone());
    return r;
  });
  if (!kept) return net;
  const slow = new Promise(r => setTimeout(() => r(kept), 4000));
  return Promise.race([net.then(r => r.ok ? r : kept, () => kept), slow]);
}

async function keep(req) {
  const c = await caches.open(NAME), kept = await c.match(req);
  if (kept) return kept;
  const r = await fetch(req);
  if (r.ok) await c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.searchParams.has('check')) return;
  const bare = u.origin + u.pathname;
  if (bare === HOME || bare === HOME + 'index.html') { const p = page(); e.respondWith(p); e.waitUntil(p.catch(() => {})); }
  else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com' || FILES.some(f => bare === HOME + f)) e.respondWith(keep(q));
});
