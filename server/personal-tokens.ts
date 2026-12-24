import { randomBytes, randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { type Grant, permissions, type Scope } from '../shared/mcp-grants.js';
import { type AuthConfig, digest } from './auth/config.js';

const day = 86400000;
const scopes = z
  .array(z.enum(Object.keys(permissions) as [Scope, ...Scope[]]))
  .max(5)
  .refine((s) => s.includes('read') && new Set(s).size === s.length);
const input = z
  .object({
    name: z.string().trim().min(1).max(60),
    scopes,
    expiresAt: z.number().int()
  })
  .strict();

// Separate from art backups so restoring artwork cannot resurrect a revoked grant.
export function personalTokens(path: string, auth: AuthConfig) {
  const owner = JSON.stringify([auth.appOrigin, auth.allowedGitHubUserId]);
  const db = new Database(path);
  db.exec(`CREATE TABLE IF NOT EXISTS grants (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL,
 hash BLOB UNIQUE NOT NULL, scopes TEXT NOT NULL, expiresAt INTEGER NOT NULL, lastUsed INTEGER)`);
  const create = db.transaction((request: unknown) => {
    const parsed = input.safeParse(request);
    if (!parsed.success) return;
    const { name, scopes, expiresAt } = parsed.data;
    const now = Date.now();
    if (expiresAt <= now || expiresAt > now + 365 * day) return;
    db.prepare('DELETE FROM grants WHERE expiresAt<=?').run(now);
    if (db.prepare('SELECT 1 FROM grants WHERE owner=? LIMIT 1 OFFSET 49').get(owner)) return;
    const id = randomUUID();
    const token = 'tri_' + randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO grants(id,owner,name,hash,scopes,expiresAt) VALUES(?,?,?,?,?,?)').run(
      id,
      owner,
      name,
      digest(token),
      JSON.stringify(scopes),
      expiresAt
    );
    return { id, token, expiresAt };
  });
  return {
    issue: (request: unknown) => create.immediate(request),
    list(): Grant[] {
      const rows = db
        .prepare(
          'SELECT id,name,scopes,expiresAt,lastUsed FROM grants WHERE owner=? AND expiresAt>? ORDER BY rowid DESC'
        )
        .all(owner, Date.now()) as (Omit<Grant, 'scopes'> & { scopes: string })[];
      return rows.map((row) => ({ ...row, scopes: scopes.parse(JSON.parse(row.scopes)) }));
    },
    authorize(token: string) {
      if (!/^tri_[\w-]{43}$/.test(token)) return;
      const now = Date.now();
      const row = db
        .prepare('UPDATE grants SET lastUsed=? WHERE hash=? AND owner=? AND expiresAt>? RETURNING scopes')
        .get(now, digest(token), owner, now) as { scopes: string } | undefined;
      return row && scopes.parse(JSON.parse(row.scopes));
    },
    revoke(id: string) {
      db.prepare('DELETE FROM grants WHERE owner=? AND id=?').run(owner, id);
    },
    close() {
      db.close();
    }
  };
}
