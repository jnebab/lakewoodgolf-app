/* Lakewood Golf service worker (generated at build time from pwa/sw.template.js). */
const VERSION = 'a01aa341a3ab';
const CACHE = `lakewood-golf-${VERSION}`;
/** App shell: every file needed to start the app with no signal. Paths are relative to the scope. */
const PRECACHE = ["./","index.html","manifest.webmanifest","icon.svg","icon-180.png","icon-192.png","icon-512.png","icon-maskable-512.png","assets/dist-BLm7Vzq0.js","assets/index-Pkkj9Tpq.css","assets/index-s--o4yRa.js","assets/supabaseRemote-Cf4FMHOl.js"];
/** How long to wait for the network before using the saved copy of the page. */
const NETWORK_TIMEOUT_MS = 3000;

const scoped = (path) => new URL(path, self.registration.scope).href;
const INDEX_URL = scoped('./index.html');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map(scoped)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lakewood-golf-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Pages: try the network briefly (to pick up updates), otherwise open instantly from the cache. */
async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(INDEX_URL, response.clone());
    return response;
  });
  try {
    return await withTimeout(network, NETWORK_TIMEOUT_MS);
  } catch {
    const cached = await cache.match(INDEX_URL);
    if (cached) {
      network.catch(() => {}); // let the update finish in the background
      return cached;
    }
    return network;
  }
}

/** Files (scripts, styles, icons): cache first; built files have unique names per version. */
async function handleAsset(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? handleNavigation(request) : handleAsset(request));
});
