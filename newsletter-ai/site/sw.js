// Opens "השבוע בבינה" without a network, and faster with one. build.mjs fills in the three marks below and puts the file at
// the site's root. Pages come from the network when it answers in time, so a new issue is seen at once; scripts, styles and
// letters carry their content's mark in the address, so a copy of one is always right; pictures are kept up to a limit.
const VERSION = '__VERSION__', CORE = '__CORE__', NEWEST = '__NEWEST__';
const FILES = `files-${VERSION}`, PAGES = 'pages', PICS = 'pics', MOST = 180;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(FILES)).addAll(CORE.filter((u) => u !== '/')); const pages = await caches.open(PAGES);
  await Promise.all(['/', `/${NEWEST}/`].map((u) => pages.add(new Request(u, { cache: 'reload' })))); await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('files-') && k !== FILES) await caches.delete(k); await self.clients.claim(); })()));

const kept = async (name, req) => (await caches.open(name)).match(req, { ignoreSearch: false });
const keep = async (name, req, res) => { if (!res.ok || res.type === 'opaque') return; const c = await caches.open(name); await c.put(req, res); if (name !== PICS) return; const all = await c.keys(); for (const k of all.slice(0, Math.max(0, all.length - MOST))) await c.delete(k); };
/** The network's answer, or after `ms` the copy, and with no copy whatever the network says in the end. */
const fresh = async (e, name, req, ms, page) => {
  const net = fetch(req).then((r) => { e.waitUntil(keep(name, req, r.clone())); return r; }), late = new Promise((r) => { setTimeout(r, ms); });
  const first = await Promise.race([net.catch(() => null), late]); if (first) return first;
  return await kept(name, req) || net.catch(async () => (page && await kept(name, '/')) || Response.error());
};
const copy = async (e, name, req) => { const c = await kept(name, req); if (c) return c; const r = await fetch(req); e.waitUntil(keep(name, req, r.clone())); return r; };

self.addEventListener('fetch', (e) => {
  const { request: req } = e, u = new URL(req.url); if (req.method !== 'GET' || u.origin !== location.origin) return;
  if (req.mode === 'navigate') return e.respondWith(fresh(e, PAGES, new Request(u.origin + u.pathname), 3500, true).then((r) => (r.redirected ? new Response(r.body, { status: r.status, headers: r.headers }) : r)));
  if (u.pathname === '/_vercel/image' || u.pathname.startsWith('/assets/radar/')) return e.respondWith(copy(e, PICS, req));
  if (u.pathname.startsWith('/assets/') && (u.search || u.pathname.startsWith('/assets/fonts/'))) return e.respondWith(copy(e, FILES, req));
  if (/\.json$/.test(u.pathname) || u.pathname.startsWith('/weeks/')) return e.respondWith(fresh(e, PAGES, req, 3500));
});
