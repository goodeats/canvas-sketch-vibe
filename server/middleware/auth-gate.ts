import cookieSession from 'cookie-session';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { type AuthConfig, safeNext } from '../auth/config.js';
import { SESSION_MS } from '../auth/constants.js';
import { misdirectedGithubCallbackParams, signedIn } from '../auth/flow.js';
import { logAuth } from '../auth/log.js';
import { sanitizeLoggedOrigin } from '../auth/origins.js';
import type { AppStore } from '../persistence/index.js';

const pwaAsset =
  /^\/(?:sw\.js|manifest\.webmanifest|offline\.html|pwa-precache\.json|icons\/[A-Za-z0-9._-]+\.png)$/;
/** Built CSS/JS for React Router pages (including signed-out `/login`). */
const clientAsset = /^\/assets(?:\/|$)/;
/** Opt-in share links are read-only and signed out. A malformed slug 404s in the route, not at the login page. */
const publicShare = /^\/s(?:\/|$)/;
/**
 * Public marketing landings (PAT-231). GET/HEAD only. Unlike `/s`, these stay after the
 * session cookie so a signed-in owner can preview draft landings at the same `/o/:slug`.
 */
const publicLanding = /^\/o(?:\/|$)/;
const authPublic = /^\/(?:login|logout|logout-everywhere|auth)(?:\/|$)/;

function isPwaAsset(pathname: string): boolean {
  return pwaAsset.test(pathname);
}

function isClientAsset(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && clientAsset.test(pathname);
}

function isPublicShare(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && publicShare.test(pathname);
}

function isPublicLanding(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && publicLanding.test(pathname);
}

function isAuthPublic(pathname: string): boolean {
  return authPublic.test(pathname);
}

const minute = 60_000;

function authMeta(request: Request) {
  return {
    method: request.method,
    path: request.path,
    origin: sanitizeLoggedOrigin(request.get('origin')),
    host: request.get('host'),
    protocol: request.protocol,
    forwardedProto: request.get('x-forwarded-proto'),
    forwardedHost: request.get('x-forwarded-host'),
    flyClientIp: request.get('fly-client-ip'),
    ip: request.ip,
    secure: request.secure,
    hasCookieHeader: Boolean(request.headers.cookie)
  };
}

/**
 * Cookie session + require-auth gate. Login, GitHub OAuth, and logout live in
 * React Router `_auth` route modules (PAT-109). This middleware still owns the
 * session cookie and redirects unsigned-in HTML to `/login`.
 */
export function authGate(options: { store: AppStore; config: AuthConfig; secureCookies: boolean }): Router {
  const { store, config, secureCookies } = options;
  const router = Router();

  // Manifest, worker, icons, and `/assets/*` stay public so install, offline, and the
  // signed-out login document can load CSS/JS without a session cookie.
  // Read the optional cookie on public shares and landings for signed-in navigation.
  // Auth paths fall through to React Router (session cookie still applied above).
  router.use((request, _response, next) => {
    if (
      (request.method === 'GET' && isPwaAsset(request.path)) ||
      isClientAsset(request.method, request.path)
    ) {
      next('router');
      return;
    }
    next();
  });

  const lockedOut = (request: Request, response: Response) => {
    logAuth({ event: 'oauth_locked', reason: 'rate_limited', ...authMeta(request) });
    response.redirect(303, '/login?locked=1');
  };

  const authLimiter = rateLimit({
    windowMs: 15 * minute,
    limit: 20,
    skipSuccessfulRequests: true,
    handler: lockedOut
  });

  router.use(
    cookieSession({
      name: 'csv_session',
      keys: [config.sessionSecret],
      maxAge: SESSION_MS,
      httpOnly: true,
      // SameSite=Lax is the CSRF control (Epic Stack 035). Do not switch to SameSite=None
      // and do not add a GET handler that mutates state without bringing CSRF tokens back.
      // GitHub's OAuth callback is a top-level GET from another site; Strict would drop this cookie.
      sameSite: 'lax',
      secure: secureCookies,
      path: '/'
    })
  );

  // GET /auth/github stays on Express so the POST action's document response is
  // not revalidated away by a loader. Start (POST) and callback are React Router.
  router.get('/auth/github', (request, response) => {
    const params = new URLSearchParams();
    for (const key of ['code', 'state', 'error', 'error_description'] as const) {
      const value = request.query[key];
      if (typeof value === 'string') params.set(key, value);
    }
    const misdirected = misdirectedGithubCallbackParams(params);
    if (misdirected) {
      logAuth({
        event: 'misdirected_oauth_callback',
        reason: 'code_on_authorize_path',
        ...authMeta(request),
        hasCode: Boolean(params.get('code')),
        hasQueryState: Boolean(params.get('state'))
      });
      response.redirect(303, `/auth/github/callback?${misdirected.toString()}`);
      return;
    }
    response.redirect(303, `/login?next=${encodeURIComponent(safeNext(request.query.next))}`);
  });

  // Rate-limit OAuth start and callback, then hand the request to React Router.
  router.post('/auth/github', authLimiter, (_request, _response, next) => {
    next('router');
  });
  router.get('/auth/github/callback', authLimiter, (_request, _response, next) => {
    next('router');
  });
  // Staging-only seeded login (PAT-440). Same limiter as OAuth; React Router returns 404 when disabled.
  router.get('/auth/staging-test-login', authLimiter, (_request, _response, next) => {
    next('router');
  });
  router.post('/auth/staging-test-login', authLimiter, (_request, _response, next) => {
    next('router');
  });

  router.use((request, _response, next) => {
    if (
      isPublicShare(request.method, request.path) ||
      isAuthPublic(request.path) ||
      isPublicLanding(request.method, request.path)
    ) {
      next('router');
      return;
    }
    next();
  });

  router.use((request, response, next) => {
    const session = signedIn(store, request.session);
    if (session) {
      next();
      return;
    }
    if (request.session?.sessionId) {
      request.session.sessionId = undefined;
    }
    // Route discovery expects JSON. Ask React Router to retry as a document instead.
    if (request.method === 'GET' && request.path === '/__manifest') {
      response.set('X-Remix-Reload-Document', 'true').status(204).end();
      return;
    }
    const wantsPage =
      request.method === 'GET' &&
      !request.path.endsWith('.data') &&
      !request.path.startsWith('/api/') &&
      request.accepts(['html', 'json']) === 'html';
    if (wantsPage || request.path === '/oauth/authorize') {
      response.redirect(303, `/login?next=${encodeURIComponent(request.originalUrl)}`);
      return;
    }
    response.status(401).json({ error: 'Sign in required', login: '/login' });
  });

  return router;
}
