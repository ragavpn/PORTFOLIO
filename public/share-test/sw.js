// Throwaway test. Catches what Android's Share menu sends and keeps it on the phone only.
const BOX = 'share-test';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'POST' || u.pathname !== '/share-test/receive') return;
  e.respondWith((async () => {
    let got;
    try {
      const f = await e.request.formData(), parts = [];
      for (const [field, v] of f.entries()) {
        if (typeof v === 'string') { parts.push({ field, text: v }); continue; }
        const p = { field, file: v.name, type: v.type, bytes: v.size };
        if (v.type.startsWith('text/')) p.text = (await v.text()).slice(0, 5000);
        parts.push(p);
      }
      got = { at: new Date().toISOString(), parts };
    } catch (err) { got = { at: new Date().toISOString(), error: String(err) }; }
    const c = await caches.open(BOX), old = await c.match('/share-test/log');
    const log = old ? await old.json() : [];
    log.unshift(got);
    await c.put('/share-test/log', new Response(JSON.stringify(log.slice(0, 10))));
    return Response.redirect('/share-test/index.html?got=1', 303);
  })());
});
