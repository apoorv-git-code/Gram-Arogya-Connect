'use strict';

// Change the revision whenever a shell asset changes. Leave existing tabs on
// their current revision until the browser activates the new worker.
const PREFIX = 'gram-arogya-';
const CACHE = PREFIX + 'shell-20261229-10';
const ASSETS = new Set([
  '/index.html', '/manifest.webmanifest', '/socket.io/socket.io.js',
  '/css/app-icon.svg', '/css/village.svg', '/css/style.css', '/css/doctor.css', '/css/desk.css', '/js/desk.js',
  '/css/visits.css', '/css/worker.css', '/css/care.css',
  '/js/app.js', '/js/doctor.js', '/js/visits.js', '/js/worker.js',
  '/js/care.js', '/js/locales.js', '/js/recovery.js',
  '/css/voice.css', '/js/voice.js', '/css/offline.css', '/js/offline.js',
  '/images/sunita-tai.webp', '/images/gram-arogya-connect-logo.png'
]);

async function installShell() {
  const cache = await caches.open(CACHE);
  try {
    // Ignore the HTTP cache on an upgrade. Reject an accidental 200 OK SPA
    // fallback for a missing script, image or stylesheet.
    const entries = await Promise.all([...ASSETS].map(async path => {
      const response = await fetch(path, { cache: 'reload', credentials: 'omit', referrer: '' });
      const html = /^text\/html\b/i.test(response.headers.get('content-type') || '');
      if (!response.ok || response.redirected || html !== (path === '/index.html')) {
        throw new Error('Unavailable shell asset ' + path);
      }
      return [path, response];
    }));
    await Promise.all(entries.map(([path, response]) => cache.put(path, response)));
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

self.addEventListener('install', event => event.waitUntil(installShell()));

async function activateShell() {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE)
    .map(key => caches.delete(key)));
  await self.clients.claim();
}

self.addEventListener('activate', event => event.waitUntil(activateShell()));

async function readShell(path, request) {
  const cache = await caches.open(CACHE);
  const response = await cache.match(path);
  return response || fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  // Never write runtime requests or results to storage. In particular, leave
  // doctor links, API traffic and Socket.IO polling entirely outside the shell.
  if (request.mode === 'navigate') {
    if (path === '/' || path === '/index.html') {
      event.respondWith(readShell('/index.html', request));
    }
    return;
  }
  if (path === '/index.html' || !ASSETS.has(path)) return;
  if ([...url.searchParams.keys()].some(key => key !== 'v')) return;
  event.respondWith(readShell(path, request));
});
