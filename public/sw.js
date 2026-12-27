// LEXIO service worker.
// - The whole app (page, code, styles, dictionaries, sounds, icons) is
//   downloaded once when this worker installs and then comes from the phone:
//   opening the app downloads nothing but the page, and with no network it
//   still opens and plays (solo; rooms, rankings and scores need the server).
//   All but the ON_DEMAND files (music, what needs a connection), saved the
//   first time each is used.
// - /assets/ files carry a hash of their content in the name, so a name never
//   changes meaning: a new build only downloads the files that changed.
// - The page goes to the network first (a new deploy is picked up as soon as
//   it's out) and falls back to the saved copy when there's no network or it
//   takes too long.
// - The API / Supabase are never touched.
// The build (vite.config.ts, `precacheServiceWorker`) replaces the lists below
// with the build's files and its id; in dev this file runs as is (empty lists).

const BUILD = "dev";
const PRECACHE = [];
// The build's other files (ON_DEMAND in vite.config.ts): saved when first used
const ON_DEMAND = [];

// Same name as before: players keep the files they already have
const CACHE = "lexio-assets-v1";
// The page and the public files (names without a hash), refreshed with every build
const SHELL = "lexio-shell-v1";
const SHELL_FILES = [
  "/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
];
// How long the page may take before the saved one is shown
const PAGE_TIMEOUT_MS = 3500;

const isHtml = (response) => (response.headers.get("content-type") || "").includes("text/html");

async function precache() {
  const assets = await caches.open(CACHE);
  // Hashed files: only the ones missing (unchanged files are not downloaded again)
  const have = new Set((await assets.keys()).map((r) => new URL(r.url).pathname));
  const missing = PRECACHE.filter((path) => !have.has(path));
  // A few at a time: a phone on mobile data doesn't like 100 requests at once
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(
      missing.slice(i, i + 6).map(async (path) => {
        const response = await fetch(path);
        // (a file that's gone comes back as the page, rewritten by Vercel)
        if (!response.ok || isHtml(response)) throw new Error(`precache ${path}: ${response.status}`);
        await assets.put(path, response);
      }),
    );
  }
  // The page last, once every file it points to is saved: the saved page
  // always matches the saved files
  if (BUILD === "dev") return;
  const shell = await caches.open(SHELL);
  await Promise.all(
    SHELL_FILES.map(async (path) => {
      const response = await fetch(path, { cache: "reload" });
      if (!response.ok) throw new Error(`precache ${path}: ${response.status}`);
      await shell.put(path, response);
    }),
  );
}

self.addEventListener("install", (event) => {
  // If something fails the old worker stays and this one is tried again on
  // the next visit
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Old builds' files: gone (an open tab still on an old build that asks
      // for one gets it from the network, or reloads, see errorReporting.ts)
      if (BUILD !== "dev") {
        const keep = new Set([...PRECACHE, ...ON_DEMAND]);
        const assets = await caches.open(CACHE);
        for (const request of await assets.keys()) {
          if (!keep.has(new URL(request.url).pathname)) await assets.delete(request);
        }
      }
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith("lexio-") && n !== CACHE && n !== SHELL).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

async function fromCache(request, event) {
  const cache = await caches.open(CACHE);
  // (ignoreVary: a server that sends "Vary: Origin" would make a module
  // request, which carries an Origin header, miss the saved file)
  const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.status === 200 && !isHtml(response)) {
    event.waitUntil(cache.put(request, response.clone()));
  }
  return response;
}

async function page(request) {
  const saved = () => caches.open(SHELL).then((c) => c.match("/", { ignoreVary: true }));
  try {
    const response = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        // Too slow: the saved page, if there is one (else keep waiting)
        saved().then((r) => (r ? resolve(r) : null), () => null);
      }, PAGE_TIMEOUT_MS);
      fetch(request).then(
        (r) => (clearTimeout(timer), resolve(r)),
        (e) => (clearTimeout(timer), reject(e)),
      );
    });
    // (a server error: better the saved page)
    if (response.status >= 500) return (await saved()) || response;
    return response;
  } catch (error) {
    const r = await saved();
    if (r) return r;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  // Audio / video elements ask for byte ranges (Safari wants a 206 back):
  // left to the browser
  if (request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // The legal pages are real files, not the app
    if (url.pathname.endsWith(".html")) return;
    event.respondWith(page(request));
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(fromCache(request, event).catch(() => fetch(request)));
    return;
  }
  if (SHELL_FILES.includes(url.pathname) && url.pathname !== "/") {
    event.respondWith(
      caches
        .open(SHELL)
        .then((c) => c.match(url.pathname, { ignoreVary: true }))
        .then((hit) => hit || fetch(request)),
    );
  }
});
