import type { RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { GITHUB_PROVIDER } from '@canvas-sketch-vibe/triangle-core/store';
import { type AuthConfig, equalDigest, safeNext } from './config.js';
import { HONEYPOT_FIELD, SESSION_MS } from './constants.js';
import {
  createAuthorizationUrl,
  exchangeAuthorizationCode,
  GitHubOAuthError,
  generatePkce,
  generateState,
  getGitHubUser
} from './github.js';
import { logAuth } from './log.js';
import { callbackUrl, sanitizeLoggedOrigin } from './origins.js';

export type CookieSessionBag = {
  sessionId?: string;
  oauthAttemptId?: string;
};

export type AuthRequestMeta = {
  method: string;
  path: string;
  origin?: string;
  host?: string;
  protocol?: string;
  forwardedProto?: string;
  forwardedHost?: string;
  flyClientIp?: string;
  ip?: string;
  secure?: boolean;
  hasCookieHeader: boolean;
};

export function authRequestMeta(input: {
  method: string;
  path: string;
  origin?: string | null;
  host?: string | null;
  protocol?: string;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  flyClientIp?: string | null;
  ip?: string;
  secure?: boolean;
  cookie?: string | null;
}): AuthRequestMeta {
  return {
    method: input.method,
    path: input.path,
    origin: sanitizeLoggedOrigin(input.origin ?? undefined),
    host: input.host ?? undefined,
    protocol: input.protocol,
    forwardedProto: input.forwardedProto ?? undefined,
    forwardedHost: input.forwardedHost ?? undefined,
    flyClientIp: input.flyClientIp ?? undefined,
    ip: input.ip,
    secure: input.secure,
    hasCookieHeader: Boolean(input.cookie)
  };
}

export function honeypotFilled(form: FormData | URLSearchParams | Record<string, unknown>): boolean {
  const value =
    form instanceof FormData || form instanceof URLSearchParams
      ? form.get(HONEYPOT_FIELD)
      : form[HONEYPOT_FIELD];
  return typeof value === 'string' && value.trim() !== '';
}

export function signedIn(store: RecipeStore, session: CookieSessionBag | null | undefined) {
  const sessionId = session?.sessionId;
  if (!sessionId) return undefined;
  return store.auth.getValidSession(sessionId);
}

export function clearOAuthAttempt(store: RecipeStore, session: CookieSessionBag | null | undefined) {
  const attemptId = session?.oauthAttemptId;
  if (attemptId) store.auth.deleteOAuthAttempt(attemptId);
  if (session) session.oauthAttemptId = undefined;
}

function oauthCallbackRejectReason(
  meta: AuthRequestMeta,
  session: CookieSessionBag | null | undefined,
  attempt: { state: string } | undefined,
  code: string,
  state: string,
  queryError: string | undefined
): string {
  if (queryError === 'access_denied') return 'github_access_denied';
  if (queryError) return 'github_query_error';
  if (!code) return 'missing_code';
  if (!state) return 'missing_query_state';
  if (!meta.hasCookieHeader) return 'missing_cookie';
  if (!session?.oauthAttemptId && !session?.sessionId) return 'cookie_unreadable';
  if (!session?.oauthAttemptId || !attempt) return 'missing_oauth_state';
  if (!equalDigest(state, attempt.state)) return 'state_mismatch';
  return 'unknown';
}

export type StartGithubResult =
  | { kind: 'honeypot'; next: string }
  | { kind: 'redirect'; authorizeUrl: string };

export function startGithubOAuth(options: {
  store: RecipeStore;
  config: AuthConfig;
  session: CookieSessionBag;
  next: unknown;
  form: FormData | URLSearchParams | Record<string, unknown>;
  meta: AuthRequestMeta;
}): StartGithubResult {
  const { store, config, session, form, meta } = options;
  const next = safeNext(options.next);
  if (honeypotFilled(form)) {
    logAuth({ event: 'oauth_start_rejected', reason: 'honeypot', ...meta });
    return { kind: 'honeypot', next };
  }
  const state = generateState();
  const pkce = generatePkce();
  if (session.oauthAttemptId) {
    store.auth.deleteOAuthAttempt(session.oauthAttemptId);
  }
  const attempt = store.auth.createOAuthAttempt({
    state,
    codeVerifier: pkce.verifier,
    nextPath: next
  });
  session.oauthAttemptId = attempt.id;
  const authorizeUrl = createAuthorizationUrl({
    clientId: config.clientId,
    redirectUri: callbackUrl(config.appOrigin),
    state,
    codeChallenge: pkce.challenge
  }).toString();
  return { kind: 'redirect', authorizeUrl };
}

export type CompleteGithubResult =
  | { kind: 'redirect'; to: string }
  | { kind: 'denied' }
  | { kind: 'error'; status: number; message: string };

export async function completeGithubOAuth(options: {
  store: RecipeStore;
  config: AuthConfig;
  fetchImpl: typeof fetch;
  session: CookieSessionBag;
  setSession: (value: CookieSessionBag | null) => void;
  searchParams: URLSearchParams;
  meta: AuthRequestMeta;
}): Promise<CompleteGithubResult> {
  const { store, config, fetchImpl, session, setSession, searchParams, meta } = options;
  const redirectUri = callbackUrl(config.appOrigin);

  const fail = (status: number, message: string): CompleteGithubResult => {
    clearOAuthAttempt(store, session);
    return { kind: 'error', status, message };
  };

  const queryError = searchParams.get('error') ?? undefined;
  if (queryError === 'access_denied') {
    logAuth({ event: 'oauth_callback_rejected', reason: 'github_access_denied', ...meta });
    return fail(401, 'GitHub sign-in was cancelled.');
  }
  if (queryError) {
    logAuth({
      event: 'oauth_callback_rejected',
      reason: 'github_query_error',
      githubError: queryError,
      ...meta
    });
    return fail(401, 'GitHub sign-in failed.');
  }

  const code = searchParams.get('code') ?? '';
  const state = searchParams.get('state') ?? '';
  const attemptId = session.oauthAttemptId;
  const attempt = attemptId ? store.auth.takeOAuthAttempt(attemptId) : undefined;
  const next = safeNext(attempt?.nextPath);
  if (!code || !state || !attempt || !equalDigest(state, attempt.state)) {
    logAuth({
      event: 'oauth_callback_rejected',
      reason: oauthCallbackRejectReason(meta, session, attempt, code, state, queryError),
      ...meta,
      hasCode: Boolean(code),
      hasQueryState: Boolean(state),
      hasOAuthAttempt: Boolean(attempt)
    });
    return fail(400, 'Sign-in could not be verified. Start again from the login page.');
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
    session.oauthAttemptId = undefined;

    if (String(profile.id) !== config.allowedGitHubUserId) {
      logAuth({
        event: 'oauth_denied_user',
        reason: 'user_not_allowlisted',
        ...meta
      });
      return { kind: 'denied' };
    }

    const providerId = String(profile.id);
    const existing = store.auth.findConnection(GITHUB_PROVIDER, providerId);
    const details = { username: profile.login, name: profile.name, email: profile.email };
    const user = existing
      ? store.auth.updateUserProfile(existing.userId, details)
      : store.auth.createUserWithConnection({ providerId, ...details });
    const created = store.auth.createSession(user.id, new Date(Date.now() + SESSION_MS));
    setSession({ sessionId: created.id });
    logAuth({ event: 'oauth_signed_in', ...meta });
    return { kind: 'redirect', to: next };
  } catch (error) {
    const githubError = error instanceof GitHubOAuthError ? error.message : 'unknown';
    logAuth({
      event: 'oauth_callback_rejected',
      reason: error instanceof GitHubOAuthError ? 'github_exchange_failed' : 'github_exchange_unknown',
      githubError,
      ...meta
    });
    return fail(401, 'GitHub sign-in failed.');
  }
}

export function logoutSession(options: {
  store: RecipeStore;
  session: CookieSessionBag | null | undefined;
  setSession: (value: CookieSessionBag | null) => void;
  everywhere: boolean;
}) {
  const { store, session, setSession, everywhere } = options;
  const valid = signedIn(store, session);
  if (everywhere && valid) store.auth.deleteSessionsForUser(valid.userId);
  else if (session?.sessionId) store.auth.deleteSession(session.sessionId);
  setSession(null);
}

export function misdirectedGithubCallbackParams(searchParams: URLSearchParams): URLSearchParams | null {
  const code = searchParams.get('code') ?? '';
  const state = searchParams.get('state') ?? '';
  const queryError = searchParams.get('error') ?? '';
  if (!code && !state && !queryError) return null;
  const params = new URLSearchParams();
  for (const key of ['code', 'state', 'error', 'error_description'] as const) {
    const value = searchParams.get(key);
    if (value) params.set(key, value);
  }
  return params;
}
