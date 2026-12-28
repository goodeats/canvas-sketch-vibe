import { randomBytes, randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import type { Scope } from '../shared/mcp-grants.js';
import { type AuthConfig, digest } from './auth/config.js';
import { STAGING_ORIGIN } from './auth/origins.js';

const secret = () => randomBytes(32).toString('base64url');
const day = 86400000;
export type Client = { id: string; name: string; redirect: string };

export function oauthStore(path: string, auth: AuthConfig) {
  const db = new Database(path);
  const owner = JSON.stringify([auth.appOrigin, auth.allowedGitHubUserId]);
  const resource = auth.appOrigin + '/mcp';
  db.exec(`CREATE TABLE IF NOT EXISTS oauth_clients(id TEXT PRIMARY KEY,name TEXT NOT NULL,redirect TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS oauth_codes(hash BLOB PRIMARY KEY,owner TEXT NOT NULL,client TEXT NOT NULL,
 redirect TEXT NOT NULL,resource TEXT NOT NULL,challenge TEXT NOT NULL, scopes TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS oauth_grants(id TEXT PRIMARY KEY,owner TEXT NOT NULL,client TEXT NOT NULL,
 resource TEXT NOT NULL, scopes TEXT NOT NULL,expires INTEGER NOT NULL,revoked INTEGER);
 CREATE TABLE IF NOT EXISTS oauth_tokens(hash BLOB PRIMARY KEY,grantId TEXT NOT NULL REFERENCES oauth_grants(id),
 kind TEXT NOT NULL,expires INTEGER NOT NULL)`);
  if (
    auth.appOrigin === STAGING_ORIGIN ||
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(auth.appOrigin).hostname)
  )
    db.prepare('INSERT OR IGNORE INTO oauth_clients VALUES(?,?,?)').run(
      'triangle-test',
      'Triangle test client',
      'http://127.0.0.1:8765/callback'
    );
  const exchange = db.transaction((code: string, client: string, redirect: string, verifier: string) => {
    const now = Date.now();
    const row = db
      .prepare(
        `DELETE FROM oauth_codes WHERE hash=? AND owner=? AND client=? AND redirect=? AND resource=? AND challenge=? AND expires>? RETURNING scopes`
      )
      .get(digest(code), owner, client, redirect, resource, digest(verifier).toString('base64url'), now) as
      | { scopes: string }
      | undefined;
    if (!row) return;
    const id = randomUUID();
    db.prepare('INSERT INTO oauth_grants(id,owner,client,resource,scopes,expires) VALUES(?,?,?,?,?,?)').run(
      id,
      owner,
      client,
      resource,
      row.scopes,
      now + 90 * day
    );
    const access_token = 'tro_' + secret();
    const refresh_token = 'trr_' + secret();
    const insert = db.prepare('INSERT INTO oauth_tokens(hash,grantId,kind,expires) VALUES(?,?,?,?)');
    insert.run(digest(access_token), id, 'access', now + 3600000);
    insert.run(digest(refresh_token), id, 'refresh', now + 30 * day);
    return { access_token, refresh_token, token_type: 'Bearer', expires_in: 3600, scope: row.scopes };
  });
  return {
    resource,
    client(id: string, redirect: string) {
      return db.prepare('SELECT * FROM oauth_clients WHERE id=? AND redirect=?').get(id, redirect) as
        | Client
        | undefined;
    },
    issue(client: Client, challenge: string, scopes: Scope[]) {
      const code = secret();
      db.prepare('DELETE FROM oauth_codes WHERE expires<=?').run(Date.now());
      db.prepare(
        'INSERT INTO oauth_codes(hash,owner,client,redirect,resource,challenge,scopes,expires) VALUES(?,?,?,?,?,?,?,?)'
      ).run(
        digest(code),
        owner,
        client.id,
        client.redirect,
        resource,
        challenge,
        scopes.join(' '),
        Date.now() + 60000
      );
      return code;
    },
    exchange: exchange.immediate,
    authorize(token: string) {
      if (!/^tro_[\w-]{43}$/.test(token)) return;
      const now = Date.now();
      const row = db
        .prepare(`SELECT g.scopes FROM oauth_tokens t JOIN oauth_grants g ON t.grantId=g.id
 WHERE t.hash=? AND t.kind='access' AND t.expires>? AND g.owner=? AND g.resource=? AND g.expires>? AND g.revoked IS NULL`)
        .get(digest(token), now, owner, resource, now) as { scopes: string } | undefined;
      return row?.scopes.split(' ') as Scope[] | undefined;
    },
    close: () => db.close()
  };
}
