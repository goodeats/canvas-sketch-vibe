/* trAIngles shell. Keep shouldBypass in sync with shared/pwa/cache-policy.ts. */
const CACHE = 'traingles-shell-v1';
const SHELL = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png'
];

function shouldBypass(pathname, method) {
  if (pathname === '/healthz' || pathname.startsWith('/healthz/')) return true;
  if (pathname === '/mcp' || pathname.startsWith('/mcp/')) return true;
  if (pathname === '/api' || pathname.startsWith('/api/')) return true;
  if (pathname === '/auth' || pathname.startsWith('/auth/')) return true;
  if (pathname === '/login' || pathname.startsWith('/login/')) return true;
  if (pathname === '/logout' || pathname.startsWith('/logout')) return true;
  if (method !== 'GET' && method !== 'HEAD') return true;
  return false;
}

function isFont(request, url) {
  return request.destination === 'font' || url.pathname.endsWith('.woff2') || url.pathname.endsWith('.woff');
}

function isShellAsset(pathname) {
  return (
    pathname === '/offline.html' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/pwa-precache.json' ||
    pathname.startsWith('/icons/')
  );
}

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  try {
    const response = await fetch('/pwa-precache.json', { cache: 'no-store' });
    if (!response.ok) return;
    const files = await response.json();
    if (!Array.isArray(files)) return;
    await cache.addAll(files.filter((file) => typeof file === 'string' && !shouldBypass(new URL(file, self.location.origin).pathname, 'GET')));
  } catch {
    // Dev has no build manifest. Fonts are cached on the first fetch.
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      try {
        await cache.put(request, response.clone());
      } catch {
        // Cache API rejects responses that carry Set-Cookie.
      }
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const offline = await cache.match('/offline.html');
    if (offline) return offline;
    return new Response('Offline', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    try {
      await cache.put(request, response.clone());
    } catch {
      // Ignore responses the Cache API refuses.
    }
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (shouldBypass(url.pathname, request.method)) return;

  const accept = request.headers.get('accept');
  const html =
    (request.method === 'GET' || request.method === 'HEAD') &&
    (request.mode === 'navigate' || Boolean(accept && accept.includes('text/html')));
  if (html) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  if (isFont(request, url) || isShellAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
