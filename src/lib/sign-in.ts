export function signInHref({ pathname, search }: Pick<Location, 'pathname' | 'search'>) {
  if (/^\/(?:[\\/]|login|logout|auth)/.test(pathname)) return '/login';
  return '/login?next=' + encodeURIComponent(pathname + search);
}

export function requiresSignIn(response: Response) {
  return (
    response.status === 401 ||
    (response.redirected &&
      response.headers.get('content-type')?.includes('text/html') &&
      new URL(response.url).pathname === '/login')
  );
}

export function redirectIfSignedOut(response: Response) {
  if (!requiresSignIn(response)) return false;
  window.location.replace(signInHref(window.location));
  return true;
}
