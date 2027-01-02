import { randomUUID } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import { connections, oauthAttempts, sessions, users } from './schema.js';
import type { StoreDb } from './store-db.js';

const now = () => new Date().toISOString();

export const GITHUB_PROVIDER = 'github';
/** Seeded staging tester (PAT-440). Not a GitHub connection. */
export const STAGING_TEST_PROVIDER = 'staging-test';
export const STAGING_TEST_PROVIDER_ID = 'staging-tester';
export const STAGING_TEST_USERNAME = 'staging-tester';
export const OAUTH_ATTEMPT_TTL_MS = 10 * 60 * 1000;

export type OAuthAttempt = {
  id: string;
  state: string;
  codeVerifier: string;
  nextPath: string;
  expirationDate: string;
};

export type AuthUser = {
  id: string;
  username: string;
  name: string | null;
  email: string | null;
};

export type AuthSession = {
  id: string;
  userId: string;
  expirationDate: string;
  user: AuthUser;
};

export type GitHubProfileInput = {
  providerName?: string;
  providerId: string;
  username: string;
  name: string | null;
  email: string | null;
};

export class AuthStore {
  constructor(private readonly db: StoreDb) {}

  findConnection(providerName: string, providerId: string): { id: string; userId: string } | undefined {
    return this.db
      .select({ id: connections.id, userId: connections.userId })
      .from(connections)
      .where(and(eq(connections.providerName, providerName), eq(connections.providerId, providerId)))
      .get();
  }

  createUserWithConnection(profile: GitHubProfileInput): AuthUser {
    const timestamp = now();
    const userId = randomUUID();
    const user = {
      id: userId,
      username: profile.username,
      name: profile.name,
      email: profile.email,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    this.db.transaction((tx) => {
      tx.insert(users).values(user).run();
      tx.insert(connections)
        .values({
          id: randomUUID(),
          providerName: profile.providerName ?? GITHUB_PROVIDER,
          providerId: profile.providerId,
          userId,
          createdAt: timestamp,
          updatedAt: timestamp
        })
        .run();
    });
    return toUser(user);
  }

  /** Idempotent seed for the staging-only test login (PAT-440). */
  ensureStagingTestUser(): AuthUser {
    const existing = this.findConnection(STAGING_TEST_PROVIDER, STAGING_TEST_PROVIDER_ID);
    if (existing) {
      const row = this.db.select().from(users).where(eq(users.id, existing.userId)).get();
      if (!row) throw new Error(`staging test user missing for id "${existing.userId}"`);
      return toUser(row);
    }
    return this.createUserWithConnection({
      providerName: STAGING_TEST_PROVIDER,
      providerId: STAGING_TEST_PROVIDER_ID,
      username: STAGING_TEST_USERNAME,
      name: 'Staging Tester',
      email: null
    });
  }

  updateUserProfile(userId: string, profile: Omit<GitHubProfileInput, 'providerId'>): AuthUser {
    const timestamp = now();
    this.db
      .update(users)
      .set({
        username: profile.username,
        name: profile.name,
        email: profile.email,
        updatedAt: timestamp
      })
      .where(eq(users.id, userId))
      .run();
    const row = this.db.select().from(users).where(eq(users.id, userId)).get();
    if (!row) throw new Error(`no user with id "${userId}"`);
    return toUser(row);
  }

  createSession(userId: string, expirationDate: Date): { id: string; expirationDate: string } {
    const timestamp = now();
    const id = randomUUID();
    const expiration = expirationDate.toISOString();
    this.db
      .insert(sessions)
      .values({
        id,
        userId,
        expirationDate: expiration,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    return { id, expirationDate: expiration };
  }

  getValidSession(sessionId: string, at: Date = new Date()): AuthSession | undefined {
    const row = this.db
      .select({
        id: sessions.id,
        userId: sessions.userId,
        expirationDate: sessions.expirationDate,
        username: users.username,
        name: users.name,
        email: users.email
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, sessionId), gt(sessions.expirationDate, at.toISOString())))
      .get();
    if (!row) return undefined;
    return {
      id: row.id,
      userId: row.userId,
      expirationDate: row.expirationDate,
      user: { id: row.userId, username: row.username, name: row.name, email: row.email }
    };
  }

  deleteSession(sessionId: string): void {
    this.db.delete(sessions).where(eq(sessions.id, sessionId)).run();
  }

  deleteSessionsForUser(userId: string): void {
    this.db.delete(sessions).where(eq(sessions.userId, userId)).run();
  }

  countUsers(): number {
    const row = this.db.select({ id: users.id }).from(users).all();
    return row.length;
  }

  createOAuthAttempt(input: {
    state: string;
    codeVerifier: string;
    nextPath: string;
    ttlMs?: number;
    at?: Date;
  }): OAuthAttempt {
    const at = input.at ?? new Date();
    this.purgeExpiredOAuthAttempts(at);
    const timestamp = at.toISOString();
    const id = randomUUID();
    const expirationDate = new Date(at.getTime() + (input.ttlMs ?? OAUTH_ATTEMPT_TTL_MS)).toISOString();
    const row = {
      id,
      state: input.state,
      codeVerifier: input.codeVerifier,
      nextPath: input.nextPath,
      expirationDate,
      createdAt: timestamp
    };
    this.db.insert(oauthAttempts).values(row).run();
    return {
      id,
      state: input.state,
      codeVerifier: input.codeVerifier,
      nextPath: input.nextPath,
      expirationDate
    };
  }

  /** Delete and return the attempt if it exists and has not expired. Single-use. */
  takeOAuthAttempt(id: string, at: Date = new Date()): OAuthAttempt | undefined {
    const row = this.db.select().from(oauthAttempts).where(eq(oauthAttempts.id, id)).get();
    if (!row) return undefined;
    this.db.delete(oauthAttempts).where(eq(oauthAttempts.id, id)).run();
    if (row.expirationDate <= at.toISOString()) return undefined;
    return {
      id: row.id,
      state: row.state,
      codeVerifier: row.codeVerifier,
      nextPath: row.nextPath,
      expirationDate: row.expirationDate
    };
  }

  deleteOAuthAttempt(id: string): void {
    this.db.delete(oauthAttempts).where(eq(oauthAttempts.id, id)).run();
  }

  purgeExpiredOAuthAttempts(at: Date = new Date()): void {
    this.db.delete(oauthAttempts).where(lte(oauthAttempts.expirationDate, at.toISOString())).run();
  }
}

function toUser(row: { id: string; username: string; name: string | null; email: string | null }): AuthUser {
  return { id: row.id, username: row.username, name: row.name, email: row.email };
}
