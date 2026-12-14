// Bump CACHE (v1 -> v2) whenever you upload new versions of the files.
const CACHE = "pq-v19";
const SHELL = ["./", "index.html", "style.css", "script.js", "support.js", "manifest.json", "icon-192.png", "icon-512.png", "sync.js", "merge.js", "firebase-config.js", "content.js"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
const store = (req, res) => { if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin === location.origin) {
    // App files: open instantly from cache, refresh in the background
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => store(req, r))).then(r => {
      fetch(req).then(n => store(req, n)).catch(() => {});
      return r;
    }));
  } else {
    // Prayer times API and fonts: use the network, fall back to the last saved copy when offline
    e.respondWith(fetch(req).then(r => store(req, r)).catch(() => caches.match(req)));
  }
});
