// Serves the stored game from the phone, so it starts fast and plays without a connection.
const DOOR = 'qbgod-door', FILES = ['./', 'pack.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'], root = self.registration.scope, at = p => new URL(p, root).href;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(DOOR).then(c => c.addAll(FILES.map(f => new Request(at(f), { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(root)) return;
  const path = u.origin + u.pathname;
  if (path.startsWith(at('play/'))) return e.respondWith(game(path === at('play/') ? at('play/index.html') : path, e.request));
  if (FILES.some(f => at(f) === path)) e.respondWith(door(e.request, path));
});
async function game(path, request) {
  const now = await (await caches.open('qbgod-now')).match(at('now')), v = now && await now.text(), hit = v && await (await caches.open('qbgod-' + v)).match(path);
  return hit || (request.mode === 'navigate' ? Response.redirect(root, 302) : new Response('', { status: 404 }));
}
async function door(request, path) {
  const c = await caches.open(DOOR);
  try { const r = await fetch(request); if (r.ok) await c.put(path, r.clone()); return r; } catch { return await c.match(path) || Response.error(); }
}
