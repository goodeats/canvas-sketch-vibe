import { randomBytes } from 'node:crypto';
import type { RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { GITHUB_PROVIDER } from '@canvas-sketch-vibe/triangle-core/store';
import cookieSession from 'cookie-session';
import express, { type Request, type Response, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { type AuthConfig, equalDigest, requestOrigin, safeNext, sameOriginPost } from '../auth/config.js';
import {
  createAuthorizationUrl,
  exchangeAuthorizationCode,
  GitHubOAuthError,
  generatePkce,
  generateState,
  getGitHubUser
} from '../auth/github.js';
import { logAuth } from '../auth/log.js';
import {
  authPageHeaders,
  renderForbiddenPage,
  renderGithubRedirectPage,
  renderLoginPage
} from '../auth/pages.js';

const minute = 60_000;
export const SESSION_MS = 30 * 24 * 60 * minute;
const appName = 'Canvas Sketch Vibe';

function ensureCsrf(request: Request): string {
  if (!request.session) request.session = {};
  if (!request.session.csrf) request.session.csrf = randomBytes(32).toString('base64url');
  return request.session.csrf;
}

function readCsrf(request: Request): string | undefined {
  const body = request.body as { csrf?: unknown } | undefined;
  return typeof body?.csrf === 'string' ? body.csrf : undefined;
}

function csrfOk(request: Request): boolean {
  const expected = request.session?.csrf;
  const sent = readCsrf(request);
  return Boolean(expected && sent && equalDigest(expected, sent));
}

function signedIn(request: Request, store: RecipeStore) {
  const sessionId = request.session?.sessionId;
  if (!sessionId) return undefined;
  return store.auth.getValidSession(sessionId);
}

function clearOAuth(request: Request) {
  if (!request.session) return;
  request.session.oauthState = undefined;
  request.session.oauthVerifier = undefined;
  request.session.oauthNext = undefined;
}

function sendPage(response: Response, status: number, html: string) {
  response.status(status).set(authPageHeaders).type('html').send(html);
}

function loginHtml(request: Request, next: string, message?: string, locked?: boolean) {
  return renderLoginPage({ appName, next, csrf: ensureCsrf(request), message, locked });
}

function authMeta(request: Request) {
  return {
    method: request.method,
    path: request.path,
    origin: request.get('origin'),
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

function oauthStartRejectReason(request: Request): 'origin_mismatch' | 'csrf_missing' | 'csrf_mismatch' {
  if (!sameOriginPost(request)) return 'origin_mismatch';
  const expected = request.session?.csrf;
  const sent = readCsrf(request);
  if (!expected || !sent) return 'csrf_missing';
  return 'csrf_mismatch';
}

function oauthCallbackRejectReason(request: Request): string {
  const queryError = typeof request.query.error === 'string' ? request.query.error : undefined;
  if (queryError === 'access_denied') return 'github_access_denied';
  if (queryError) return 'github_query_error';
  const code = typeof request.query.code === 'string' ? request.query.code : '';
  const state = typeof request.query.state === 'string' ? request.query.state : '';
  if (!code) return 'missing_code';
  if (!state) return 'missing_query_state';
  const session = request.session;
  if (!request.headers.cookie) return 'missing_cookie';
  if (!session?.oauthState && !session?.oauthVerifier && !session?.csrf && !session?.sessionId) {
    return 'cookie_unreadable';
  }
  if (!session?.oauthState || !session.oauthVerifier) return 'missing_oauth_state';
  if (!equalDigest(state, session.oauthState)) return 'state_mismatch';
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
      // Lax is required: GitHub's callback is a top-level GET from another site. Strict would drop the cookie.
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
      if (!sameOriginPost(request) || !csrfOk(request)) {
        logAuth({
          event: 'oauth_start_rejected',
          reason: oauthStartRejectReason(request),
          ...authMeta(request),
          hasCsrfSession: Boolean(request.session?.csrf),
          hasCsrfBody: Boolean(readCsrf(request))
        });
        sendPage(response, 403, loginHtml(request, next, 'Sign-in could not be verified. Try again.'));
        return;
      }
      const state = generateState();
      const pkce = generatePkce();
      if (!request.session) request.session = {};
      request.session.oauthState = state;
      request.session.oauthVerifier = pkce.verifier;
      request.session.oauthNext = next;
      const redirectUri = `${requestOrigin(request)}/auth/github/callback`;
      const authorizeUrl = createAuthorizationUrl({
        clientId: config.clientId,
        redirectUri,
        state,
        codeChallenge: pkce.challenge
      }).toString();
      // 200 + meta refresh so Set-Cookie lands before the browser leaves for GitHub.
      // A 303 Location to github.com can drop the in-flight oauthState cookie on some browsers.
      response
        .status(200)
        .set({ ...authPageHeaders, Refresh: `0;url=${authorizeUrl}` })
        .type('html')
        .send(renderGithubRedirectPage({ appName, authorizeUrl }));
    }
  );

  router.get('/auth/github/callback', authLimiter, async (request, response) => {
    const fail = (status: number, message: string) => {
      clearOAuth(request);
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
    const expectedState = request.session?.oauthState;
    const codeVerifier = request.session?.oauthVerifier;
    const next = safeNext(request.session?.oauthNext);
    if (!code || !state || !expectedState || !codeVerifier || !equalDigest(state, expectedState)) {
      logAuth({
        event: 'oauth_callback_rejected',
        reason: oauthCallbackRejectReason(request),
        ...authMeta(request),
        hasCode: Boolean(code),
        hasQueryState: Boolean(state),
        hasOAuthState: Boolean(expectedState),
        hasOAuthVerifier: Boolean(codeVerifier)
      });
      fail(400, 'Sign-in could not be verified. Start again from the login page.');
      return;
    }

    try {
      const redirectUri = `${requestOrigin(request)}/auth/github/callback`;
      const accessToken = await exchangeAuthorizationCode(fetchImpl, {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        code,
        redirectUri,
        codeVerifier
      });
      const profile = await getGitHubUser(fetchImpl, accessToken);
      clearOAuth(request);

      if (String(profile.id) !== config.allowedGitHubUserId) {
        logAuth({
          event: 'oauth_denied_user',
          reason: 'user_not_allowlisted',
          ...authMeta(request)
        });
        sendPage(response, 403, renderForbiddenPage({ appName, login: '/login' }));
        return;
      }

      const providerId = String(profile.id);
      const existing = store.auth.findConnection(GITHUB_PROVIDER, providerId);
      const details = { username: profile.login, name: profile.name, email: profile.email };
      const user = existing
        ? store.auth.updateUserProfile(existing.userId, details)
        : store.auth.createUserWithConnection({ providerId, ...details });
      const session = store.auth.createSession(user.id, new Date(Date.now() + SESSION_MS));
      const csrf = ensureCsrf(request);
      request.session = { sessionId: session.id, csrf };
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
    if (!sameOriginPost(request) || !csrfOk(request)) {
      logAuth({
        event: 'logout_rejected',
        reason: oauthStartRejectReason(request),
        ...authMeta(request),
        hasCsrfSession: Boolean(request.session?.csrf),
        hasCsrfBody: Boolean(readCsrf(request))
      });
      sendPage(response, 403, loginHtml(request, '/', 'Sign-out could not be verified.'));
      return;
    }
    const session = signedIn(request, store);
    if (everywhere && session) store.auth.deleteSessionsForUser(session.userId);
    else if (request.session?.sessionId) store.auth.deleteSession(request.session.sessionId);
    request.session = null;
    response.redirect(303, '/login');
  };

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
