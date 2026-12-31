'use strict';

// Change the revision whenever a shell asset changes. Leave existing tabs on
// their current revision until the browser activates the new worker.
const PREFIX = 'gram-arogya-';
const CACHE = PREFIX + 'shell-20261231-23';
// Revision 20 shipped the same recordings. Remove this shortcut when audio changes.
const AUDIO_SOURCE = PREFIX + 'shell-20261231-20';
importScripts('/js/phrases.js');
const CLIPS = new Set(self.SunitaPhrases.urls.filter(path =>
  /^\/audio\/sunita\/(en|hi|mr)\/[a-z0-9_-]+\.(?:mp3|wav)$/i.test(path)));
const ASSETS = new Set([
  '/index.html', '/manifest.webmanifest', '/socket.io/socket.io.min.js',
  '/css/app-icon.svg', '/css/village.svg', '/css/village-land.svg', '/css/style.css', '/css/doctor.css', '/css/desk.css', '/js/desk.js',
  '/css/visits.css', '/css/worker.css', '/css/care.css',
  '/js/app.js', '/js/react-ui.js', '/js/doctor.js', '/js/visits.js', '/js/worker.js',
  '/js/react-runtime.js', '/js/asha-ui.js', '/js/doctor-ui.js',
  '/js/care.js', '/js/sunita.js', '/js/guide.js', '/js/locales.js', '/js/recovery.js',
  '/css/voice.css', '/js/phrases.js', '/js/local-audio.js', '/js/voice.js', '/css/offline.css', '/js/offline.js',
  '/images/sunita-tai.webp', '/images/gram-arogya-connect-logo.png'
]);

async function installShell() {
  const cache = await caches.open(CACHE);
  try {
    // Ignore the HTTP cache on an upgrade. Reject an accidental 200 OK SPA
    // fallback for a missing script, image or stylesheet.
    // Limit simultaneous fetches and stream each body to disk immediately.
    const paths = ASSETS.values();
    async function saveAsset(path) {
      const response = await fetch(path, { cache: 'reload', credentials: 'omit', referrer: '' });
      const html = /^text\/html\b/i.test(response.headers.get('content-type') || '');
      if (!response.ok || response.redirected || html !== (path === '/index.html')) {
        throw new Error('Unavailable shell asset ' + path);
      }
      await cache.put(path, response);
    }
    let failure;
    await Promise.all(Array.from({length: 5}, async () => {
      for (const path of paths) {
        if (failure) break;
        try { await saveAsset(path); }
        catch (error) { failure = error; break; }
      }
    }));
    if (failure) throw failure;
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  // Only public, fixed phrases are eligible. Keep the shell usable if a clip
  // is unavailable, the connection is slow or the device runs out of space.
  const previous = await caches.keys().then(keys =>
    keys.includes(AUDIO_SOURCE) ? caches.open(AUDIO_SOURCE) : null).catch(() => null);
  const clips = CLIPS.values();
  await Promise.allSettled(Array.from({length: 3}, async () => {
    for (const path of clips) {
      try {
        const cached = await previous?.match(path);
        const response = cached || await fetch(path, {
          cache:'reload', credentials:'omit', referrer:'', signal:self.AbortSignal?.timeout?.(12000)
        });
        if (response.status === 200 && !response.redirected &&
            /^audio\/(?:mpeg|wav|wave|x-wav)\b/i.test(response.headers.get('content-type') || '')) {
          await cache.put(path, response);
        }
      } catch { /* A missing recording must not block other phrases. */ }
    }
  }));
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

// Audio elements often seek with Range, even for the first play. Cache one
// complete file, then slice the requested bytes without buffering them in JS.
async function readClip(path, request) {
  const cache = await caches.open(CACHE);
  const response = await cache.match(path);
  if (!response) return fetch(request);
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') || '');
  if (!range || !(range[1] || range[2])) return response;
  const blob = await response.blob();
  const size = blob.size;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + size}});
  }
  return new Response(blob.slice(start, end + 1, blob.type), {
    status:206, headers:{
      'Accept-Ranges':'bytes',
      'Content-Range':`bytes ${start}-${end}/${size}`,
      'Content-Length':String(end - start + 1)
    }
  });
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
  if (!url.search && CLIPS.has(path)) {
    event.respondWith(readClip(path, request));
    return;
  }
  if (path === '/index.html' || !ASSETS.has(path)) return;
  if ([...url.searchParams.keys()].some(key => key !== 'v')) return;
  event.respondWith(readShell(path, request));
});
