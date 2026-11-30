// Offline support: fresh files from the network when it answers within 3 s, otherwise the saved copy.
const PREFIX = "slovohod-", CACHE = PREFIX + "v1";
const CORE = ["./", "words.txt", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

// Caches are shared by every site on this github.io address, so only this app's old ones are removed.
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function fonts(req) {
  const cache = await caches.open(CACHE), hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") await cache.put(req, res.clone());
  return res;
}

async function networkFirst(e) {
  const cache = await caches.open(CACHE);
  const net = fetch(e.request).then(async res => {
    if (res.ok) await cache.put(e.request, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(e.request, {ignoreSearch: true}) || (e.request.mode === "navigate" && await cache.match("./"));
  if (!saved) return net;
  const timeout = new Promise(done => setTimeout(done, 3000));
  return Promise.race([net, timeout]).then(res => res && res.ok ? res : saved, () => saved);
}

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (FONT_HOSTS.includes(url.hostname)) e.respondWith(fonts(e.request));
  else if (url.origin === self.location.origin) e.respondWith(networkFirst(e));
});
