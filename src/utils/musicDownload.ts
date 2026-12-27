/**
 * The music for playing with no connection. The service worker doesn't
 * download it on installing (it is over half of the app, and phones start
 * with the sound off): with the sound on, it is fetched here once, a file at
 * a time, and the worker keeps it (public/sw.js, ON_DEMAND).
 */
let asked = false;

export async function downloadMusic(urls: string[]) {
  const worker = typeof navigator === "undefined" ? undefined : navigator.serviceWorker;
  if (asked || !worker) return;
  asked = true;
  // (the very first visit: once the worker is in, or nothing would be kept)
  if (!worker.controller) {
    await new Promise((done) => worker.addEventListener("controllerchange", done, { once: true }));
  }
  try {
    // (already on the phone: the worker answers without the network)
    for (const url of urls) await (await fetch(url)).arrayBuffer();
  } catch {
    // No connection: the next time the app opens
    asked = false;
  }
}
