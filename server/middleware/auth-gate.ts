import type { RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { GITHUB_PROVIDER } from '@canvas-sketch-vibe/triangle-core/store';
import cookieSession from 'cookie-session';
import express, { type Request, type Response, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { readThemeChoice } from '../../shared/theme.js';
import { type AuthConfig, equalDigest, safeNext } from '../auth/config.js';
import {
  createAuthorizationUrl,
  exchangeAuthorizationCode,
  GitHubOAuthError,
  generatePkce,
  generateState,
  getGitHubUser
} from '../auth/github.js';
import { logAuth } from '../auth/log.js';
import { callbackUrl, sanitizeLoggedOrigin } from '../auth/origins.js';
import {
  authPageHeaders,
  HONEYPOT_FIELD,
  renderForbiddenPage,
  renderGithubRedirectPage,
  renderLoginPage
} from '../auth/pages.js';

const pwaAsset =
  /^\/(?:sw\.js|manifest\.webmanifest|offline\.html|pwa-precache\.json|icons\/[A-Za-z0-9._-]+\.png)$/;
/** Opt-in share links are read-only and signed out. A malformed slug 404s in the route, not at the login page. */
const publicShare = /^\/s(?:\/|$)/;

function isPwaAsset(pathname: string): boolean {
  return pwaAsset.test(pathname);
}

function isPublicShare(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && publicShare.test(pathname);
}

const minute = 60_000;
export const SESSION_MS = 30 * 24 * 60 * minute;
const appName = 'Canvas Sketch Vibe';

function honeypotFilled(request: Request): boolean {
  const value = (request.body as { [HONEYPOT_FIELD]?: unknown } | undefined)?.[HONEYPOT_FIELD];
  return typeof value === 'string' && value.trim() !== '';
}

function signedIn(request: Request, store: RecipeStore) {
  const sessionId = request.session?.sessionId;
  if (!sessionId) return undefined;
  return store.auth.getValidSession(sessionId);
}

function clearOAuth(request: Request, store: RecipeStore) {
  const attemptId = request.session?.oauthAttemptId;
  if (attemptId) store.auth.deleteOAuthAttempt(attemptId);
  if (request.session) request.session.oauthAttemptId = undefined;
}

function sendPage(response: Response, status: number, html: string) {
  response.status(status).set(authPageHeaders).type('html').send(html);
}

function loginHtml(request: Request, next: string, message?: string, locked?: boolean) {
  return renderLoginPage({ appName, next, message, locked, theme: readThemeChoice(request.headers.cookie) });
}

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

function oauthCallbackRejectReason(request: Request, attempt: { state: string } | undefined): string {
  const queryError = typeof request.query.error === 'string' ? request.query.error : undefined;
  if (queryError === 'access_denied') return 'github_access_denied';
  if (queryError) return 'github_query_error';
  const code = typeof request.query.code === 'string' ? request.query.code : '';
  const state = typeof request.query.state === 'string' ? request.query.state : '';
  if (!code) return 'missing_code';
  if (!state) return 'missing_query_state';
  const session = request.session;
  if (!request.headers.cookie) return 'missing_cookie';
  if (!session?.oauthAttemptId && !session?.sessionId) return 'cookie_unreadable';
  if (!session?.oauthAttemptId || !attempt) return 'missing_oauth_state';
  if (!equalDigest(state, attempt.state)) return 'state_mismatch';
  return 'unknown';
}

export function authGate(options: {
  store: RecipeStore;
  config: AuthConfig;
  fetchImpl: typeof fetch;
  secureCookies: boolean;
}): Router {
  const { store, config, fetchImpl, secureCookies } = options;
  const router = Router();
  const redirectUri = callbackUrl(config.appOrigin);

  // Manifest, worker, and icons stay public so install and offline do not depend on the session cookie.
  // `/s/<slug>` is the other signed-out surface: read-only and unlisted.
  router.use((request, _response, next) => {
    if (
      (request.method === 'GET' && isPwaAsset(request.path)) ||
      isPublicShare(request.method, request.path)
    ) {
      next('router');
      return;
    }
    next();
  });

  const lockedOut = (request: Request, response: Response) => {
    logAuth({ event: 'oauth_locked', reason: 'rate_limited', ...authMeta(request) });
    sendPage(
      response,
      429,
      loginHtml(
        request,
        safeNext(request.body?.next ?? request.query.next),
        'Too many sign-in attempts. Try again later.',
        true
      )
    );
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

  router.get('/login', (request, response) => {
    const next = safeNext(request.query.next);
    if (signedIn(request, store)) {
      response.redirect(303, next);
      return;
    }
    sendPage(response, 200, loginHtml(request, next));
  });

  router.get('/auth/github', (request, response) => {
    const code = typeof request.query.code === 'string' ? request.query.code : '';
    const state = typeof request.query.state === 'string' ? request.query.state : '';
    const queryError = typeof request.query.error === 'string' ? request.query.error : '';
    if (code || state || queryError) {
      logAuth({
        event: 'misdirected_oauth_callback',
        reason: 'code_on_authorize_path',
        ...authMeta(request),
        hasCode: Boolean(code),
        hasQueryState: Boolean(state)
      });
      const params = new URLSearchParams();
      for (const key of ['code', 'state', 'error', 'error_description'] as const) {
        const value = request.query[key];
        if (typeof value === 'string') params.set(key, value);
      }
      response.redirect(303, `/auth/github/callback?${params.toString()}`);
      return;
    }
    response.redirect(303, `/login?next=${encodeURIComponent(safeNext(request.query.next))}`);
  });

  router.post(
    '/auth/github',
    express.urlencoded({ extended: false, limit: '2kb' }),
    authLimiter,
    (request, response) => {
      const next = safeNext(request.body?.next);
      if (honeypotFilled(request)) {
        logAuth({ event: 'oauth_start_rejected', reason: 'honeypot', ...authMeta(request) });
        sendPage(response, 403, loginHtml(request, next, 'Sign-in could not be verified. Try again.'));
        return;
      }
      const state = generateState();
      const pkce = generatePkce();
      if (request.session?.oauthAttemptId) {
        store.auth.deleteOAuthAttempt(request.session.oauthAttemptId);
      }
      const attempt = store.auth.createOAuthAttempt({
        state,
        codeVerifier: pkce.verifier,
        nextPath: next
      });
      if (!request.session) request.session = {};
      request.session.oauthAttemptId = attempt.id;
      const authorizeUrl = createAuthorizationUrl({
        clientId: config.clientId,
        redirectUri,
        state,
        codeChallenge: pkce.challenge
      }).toString();
      // 200 + meta refresh so Set-Cookie lands before the browser leaves for GitHub.
      // A 303 Location to github.com can drop the in-flight oauthAttemptId cookie on some browsers.
      response
        .status(200)
        .set({ ...authPageHeaders, Refresh: `0;url=${authorizeUrl}` })
        .type('html')
        .send(
          renderGithubRedirectPage({ appName, authorizeUrl, theme: readThemeChoice(request.headers.cookie) })
        );
    }
  );

  router.get('/auth/github/callback', authLimiter, async (request, response) => {
    const fail = (status: number, message: string) => {
      clearOAuth(request, store);
      sendPage(response, status, loginHtml(request, '/', message));
    };

    const queryError = typeof request.query.error === 'string' ? request.query.error : undefined;
    if (queryError === 'access_denied') {
      logAuth({
        event: 'oauth_callback_rejected',
        reason: 'github_access_denied',
        ...authMeta(request)
      });
      fail(401, 'GitHub sign-in was cancelled.');
      return;
    }
    if (queryError) {
      logAuth({
        event: 'oauth_callback_rejected',
        reason: 'github_query_error',
        githubError: queryError,
        ...authMeta(request)
      });
      fail(401, 'GitHub sign-in failed.');
      return;
    }

    const code = typeof request.query.code === 'string' ? request.query.code : '';
    const state = typeof request.query.state === 'string' ? request.query.state : '';
    const attemptId = request.session?.oauthAttemptId;
    const attempt = attemptId ? store.auth.takeOAuthAttempt(attemptId) : undefined;
    const next = safeNext(attempt?.nextPath);
    if (!code || !state || !attempt || !equalDigest(state, attempt.state)) {
      logAuth({
        event: 'oauth_callback_rejected',
        reason: oauthCallbackRejectReason(request, attempt),
        ...authMeta(request),
        hasCode: Boolean(code),
        hasQueryState: Boolean(state),
        hasOAuthAttempt: Boolean(attempt)
      });
      fail(400, 'Sign-in could not be verified. Start again from the login page.');
      return;
    }

    try {
      const accessToken = await exchangeAuthorizationCode(fetchImpl, {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        code,
        redirectUri,
        codeVerifier: attempt.codeVerifier
      });
      const profile = await getGitHubUser(fetchImpl, accessToken);
      if (request.session) request.session.oauthAttemptId = undefined;

      if (String(profile.id) !== config.allowedGitHubUserId) {
        logAuth({
          event: 'oauth_denied_user',
          reason: 'user_not_allowlisted',
          ...authMeta(request)
        });
        sendPage(
          response,
          403,
          renderForbiddenPage({ appName, login: '/login', theme: readThemeChoice(request.headers.cookie) })
        );
        return;
      }

      const providerId = String(profile.id);
      const existing = store.auth.findConnection(GITHUB_PROVIDER, providerId);
      const details = { username: profile.login, name: profile.name, email: profile.email };
      const user = existing
        ? store.auth.updateUserProfile(existing.userId, details)
        : store.auth.createUserWithConnection({ providerId, ...details });
      const session = store.auth.createSession(user.id, new Date(Date.now() + SESSION_MS));
      request.session = { sessionId: session.id };
      logAuth({ event: 'oauth_signed_in', ...authMeta(request) });
      response.redirect(303, next);
    } catch (error) {
      const githubError = error instanceof GitHubOAuthError ? error.message : 'unknown';
      logAuth({
        event: 'oauth_callback_rejected',
        reason: error instanceof GitHubOAuthError ? 'github_exchange_failed' : 'github_exchange_unknown',
        githubError,
        ...authMeta(request)
      });
      fail(401, 'GitHub sign-in failed.');
    }
  });

  const form = express.urlencoded({ extended: false, limit: '2kb' });
  const logoutHandler = (everywhere: boolean) => (request: Request, response: Response) => {
    const session = signedIn(request, store);
    if (everywhere && session) store.auth.deleteSessionsForUser(session.userId);
    else if (request.session?.sessionId) store.auth.deleteSession(request.session.sessionId);
    request.session = null;
    response.redirect(303, '/login');
  };

  const methodNotAllowed = (_request: Request, response: Response) => {
    response.status(405).set('Allow', 'POST').json({ error: 'Use POST' });
  };

  router.get('/logout', methodNotAllowed);
  router.get('/logout-everywhere', methodNotAllowed);
  router.post('/logout', form, logoutHandler(false));
  router.post('/logout-everywhere', form, logoutHandler(true));

  router.use((request, response, next) => {
    const session = signedIn(request, store);
    if (session) {
      next();
      return;
    }
    if (request.session?.sessionId) {
      request.session.sessionId = undefined;
    }
    const wantsPage =
      request.method === 'GET' &&
      !request.path.startsWith('/api/') &&
      request.accepts(['html', 'json']) === 'html';
    if (wantsPage) {
      response.redirect(303, `/login?next=${encodeURIComponent(request.originalUrl)}`);
      return;
    }
    response.status(401).json({ error: 'Sign in required', login: '/login' });
  });

  return router;
}
