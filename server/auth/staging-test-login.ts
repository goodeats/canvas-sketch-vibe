import { dirname, join } from 'node:path';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';
import { sentryStagingFlyApp } from '../../shared/sentry/config.js';
import { type AppStore, STAGING_TEST_PROVIDER, STAGING_TEST_PROVIDER_ID } from '../persistence/index.js';
import type { AuthConfig } from './config.js';
import { equalDigest, safeNext } from './config.js';
import { SESSION_MS } from './constants.js';
import type { AuthRequestMeta, CookieSessionBag } from './flow.js';
import { logAuth } from './log.js';

export type EnvMap = Record<string, string | undefined>;

/**
 * Staging-only seeded login for agents/testers (PAT-440).
 * Enabled only on the staging Fly app (or off-Fly with SENTRY_ENVIRONMENT=staging)
 * when STAGING_TEST_LOGIN_TOKEN is set. Production always stays off.
 */
export function stagingTestLoginEnabled(env: EnvMap): boolean {
  if (!env.STAGING_TEST_LOGIN_TOKEN?.trim()) return false;
  const app = env.FLY_APP_NAME?.trim();
  if (app === sentryStagingFlyApp) return true;
  if (app) return false;
  return env.SENTRY_ENVIRONMENT?.trim() === 'staging';
}

/** Separate SQLite file so the test user cannot read or change owner art rows. */
export function stagingTestArtDbPath(env: EnvMap): string {
  const explicit = env.STAGING_TEST_ART_DB_PATH?.trim();
  if (explicit) return explicit;
  const main = env.ART_DB_PATH?.trim() || DEFAULT_DB_PATH;
  if (main === ':memory:') return ':memory:';
  return join(dirname(main), 'staging-test-art.sqlite');
}

export function parseBearer(header: string | null | undefined): string | undefined {
  if (header === undefined || header === null) return undefined;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match?.[1];
}

export function isStagingTestUser(store: AppStore, userId: string): boolean {
  const connection = store.auth.findConnection(STAGING_TEST_PROVIDER, STAGING_TEST_PROVIDER_ID);
  return Boolean(connection && connection.userId === userId);
}

export function isOwnerUser(store: AppStore, config: AuthConfig, userId: string): boolean {
  const owner = store.auth.findConnection('github', config.allowedGitHubUserId);
  return Boolean(owner && owner.userId === userId);
}

export type StagingTestLoginResult =
  { kind: 'not_found' } | { kind: 'unauthorized' } | { kind: 'redirect'; to: string };

export function completeStagingTestLogin(options: {
  store: AppStore;
  config: AuthConfig;
  env: EnvMap;
  authorizationHeader: string | null | undefined;
  session: CookieSessionBag;
  setSession: (value: CookieSessionBag | null) => void;
  next?: unknown;
  meta: AuthRequestMeta;
}): StagingTestLoginResult {
  const { store, env, authorizationHeader, setSession, meta } = options;
  if (!stagingTestLoginEnabled(env)) {
    return { kind: 'not_found' };
  }

  const expected = env.STAGING_TEST_LOGIN_TOKEN?.trim();
  if (!expected) return { kind: 'not_found' };

  const provided = parseBearer(authorizationHeader);
  if (!provided || !equalDigest(provided, expected)) {
    logAuth({ event: 'staging_test_login_rejected', reason: 'bad_token', ...meta });
    return { kind: 'unauthorized' };
  }

  const user = store.auth.ensureStagingTestUser();
  const created = store.auth.createSession(user.id, new Date(Date.now() + SESSION_MS));
  setSession({ sessionId: created.id });
  logAuth({ event: 'staging_test_login_signed_in', ...meta });
  return { kind: 'redirect', to: safeNext(options.next) };
}
