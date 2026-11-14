/**
 * Requests the service worker must not intercept.
 * Login (including POST) stays on the network so its CSP and Set-Cookie are untouched.
 * /healthz and /mcp are not handled by the worker at all.
 */
export function shouldBypassServiceWorker(pathname: string, method: string): boolean {
  if (pathname === '/healthz' || pathname.startsWith('/healthz/')) return true;
  if (pathname === '/mcp' || pathname.startsWith('/mcp/')) return true;
  if (pathname === '/api' || pathname.startsWith('/api/')) return true;
  if (pathname === '/auth' || pathname.startsWith('/auth/')) return true;
  if (pathname === '/login' || pathname.startsWith('/login/')) return true;
  if (pathname === '/logout' || pathname.startsWith('/logout')) return true;
  if (method !== 'GET' && method !== 'HEAD') return true;
  return false;
}

export function isShellAsset(pathname: string): boolean {
  return (
    pathname === '/offline.html' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/pwa-precache.json' ||
    pathname.startsWith('/icons/')
  );
}

export function isFontRequest(pathname: string, destination: string): boolean {
  return destination === 'font' || pathname.endsWith('.woff2') || pathname.endsWith('.woff');
}

export function isHtmlNavigation(mode: string, accept: string | null, method: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (mode === 'navigate') return true;
  return Boolean(accept?.includes('text/html'));
}
