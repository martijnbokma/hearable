'use strict';

const CACHE_NAME = 'hearable-shell-v4';
const SHELL_ASSETS = [
  '/styles.css?v=__ASSET_V__',
  '/shared.js',
  '/vendor/gsap.min.js',
  '/vendor/ScrollTrigger.min.js',
  '/icon.svg',
  '/manifest.webmanifest',
];

/** @type {any} */
const sw = self;

sw.addEventListener('install', (/** @type {any} */ event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  sw.skipWaiting();
});

sw.addEventListener('activate', (/** @type {any} */ event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  sw.clients.claim();
});

sw.addEventListener('fetch', (/** @type {any} */ event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== sw.location.origin) return;

  // Never cache live room routes, redirects, or WebSocket endpoints.
  if (
    url.pathname === '/ws' ||
    url.pathname === '/new' ||
    url.pathname.startsWith('/r/') ||
    url.pathname === '/sender'
  ) {
    return;
  }

  // Network-first for HTML pages and core app code so updates apply immediately.
  if (
    req.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/join' ||
    url.pathname === '/styles.css' ||
    url.pathname === '/shared.js'
  ) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && (url.pathname === '/styles.css' || url.pathname === '/shared.js')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  if (
    url.pathname.startsWith('/media/') ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fresh = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
        return cached || fresh;
      })
    );
  }
});
