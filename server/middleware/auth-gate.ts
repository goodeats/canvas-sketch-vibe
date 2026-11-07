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
import { authPageHeaders, renderForbiddenPage, renderLoginPage } from '../auth/pages.js';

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

export function authGate(options: {
  store: RecipeStore;
  config: AuthConfig;
  fetchImpl: typeof fetch;
  secureCookies: boolean;
}): Router {
  const { store, config, fetchImpl, secureCookies } = options;
  const router = Router();

  const lockedOut = (request: Request, response: Response) => {
    console.warn(`auth-gate: locked (${request.ip})`);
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
      sameSite: 'lax',
      secure: secureCookies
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
    response.redirect(303, `/login?next=${encodeURIComponent(safeNext(request.query.next))}`);
  });

  router.post(
    '/auth/github',
    express.urlencoded({ extended: false, limit: '2kb' }),
    authLimiter,
    (request, response) => {
      const next = safeNext(request.body?.next);
      if (!sameOriginPost(request) || !csrfOk(request)) {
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
      response.redirect(
        303,
        createAuthorizationUrl({
          clientId: config.clientId,
          redirectUri,
          state,
          codeChallenge: pkce.challenge
        }).toString()
      );
    }
  );

  router.get('/auth/github/callback', authLimiter, async (request, response) => {
    const fail = (status: number, message: string) => {
      clearOAuth(request);
      sendPage(response, status, loginHtml(request, '/', message));
    };

    const queryError = typeof request.query.error === 'string' ? request.query.error : undefined;
    if (queryError === 'access_denied') {
      fail(401, 'GitHub sign-in was cancelled.');
      return;
    }
    if (queryError) {
      fail(401, 'GitHub sign-in failed.');
      return;
    }

    const code = typeof request.query.code === 'string' ? request.query.code : '';
    const state = typeof request.query.state === 'string' ? request.query.state : '';
    const expectedState = request.session?.oauthState;
    const codeVerifier = request.session?.oauthVerifier;
    const next = safeNext(request.session?.oauthNext);
    if (!code || !state || !expectedState || !codeVerifier || !equalDigest(state, expectedState)) {
      console.warn(`auth-gate: bad or missing OAuth state (${request.ip})`);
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
        console.warn(`auth-gate: denied GitHub user ${profile.id} (${profile.login})`);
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
      console.warn(`auth-gate: signed in ${profile.login}`);
      response.redirect(303, next);
    } catch (error) {
      const reason = error instanceof GitHubOAuthError ? error.message : 'GitHub sign-in failed.';
      console.warn(`auth-gate: GitHub exchange failed (${request.ip}): ${reason}`);
      fail(401, 'GitHub sign-in failed.');
    }
  });

  const form = express.urlencoded({ extended: false, limit: '2kb' });
  const logoutHandler = (everywhere: boolean) => (request: Request, response: Response) => {
    if (!sameOriginPost(request) || !csrfOk(request)) {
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
