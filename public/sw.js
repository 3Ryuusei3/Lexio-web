// LEXIO service worker.
// Only /assets/ (Vite's files: their names carry a hash of their content, so
// a name never changes meaning) is kept in a cache and served from it: the
// code, the styles, the dictionaries and the sounds load once and then come
// from the phone, with no network. Everything else (the page itself, the
// API, Supabase) goes straight to the network as if there were no worker, so
// a new deploy is picked up as before.

const CACHE = "lexio-assets-v1";
// Old builds' files pile up: keep the newest ones only (one build is ~100)
const MAX_ENTRIES = 400;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("lexio-assets-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  // (keys come oldest first)
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

async function fromCache(request, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  // (a file that's gone comes back as the page itself, rewritten by Vercel:
  // never kept in its place)
  const type = response.headers.get("content-type") || "";
  if (response.status === 200 && !type.includes("text/html")) {
    event.waitUntil(cache.put(request, response.clone()).then(() => trim(cache)));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  // Audio / video elements ask for byte ranges (Safari wants a 206 back):
  // left to the browser
  if (request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/assets/")) return;
  event.respondWith(fromCache(request, event).catch(() => fetch(request)));
});
