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
    return mint(id, row.scopes, now, now + 90 * day);
  });
  function mint(id: string, scopes: string, now: number, cap: number) {
    const access_token = 'tro_' + secret();
    const refresh_token = 'trr_' + secret();
    const insert = db.prepare('INSERT INTO oauth_tokens VALUES(?,?,?,?)');
    const expires = Math.min(now + 3600000, cap);
    insert.run(digest(access_token), id, 'access', expires);
    insert.run(digest(refresh_token), id, 'refresh', Math.min(now + 30 * day, cap));
    return {
      access_token,
      refresh_token,
      token_type: 'Bearer',
      expires_in: Math.floor((expires - now) / 1000),
      scope: scopes
    };
  }
  db.exec(`CREATE TABLE IF NOT EXISTS oauth_registrations(id TEXT PRIMARY KEY,name TEXT NOT NULL,redirects TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS oauth_activity(client TEXT,owner TEXT,name TEXT,lastUsed INTEGER,PRIMARY KEY(client,owner));
  CREATE INDEX IF NOT EXISTS oauth_by_grant ON oauth_tokens(grantId)`);
  // Activity is recorded at consent, before code redemption.
  const expire = db.transaction((now: number) => {
    db.prepare(`DELETE FROM oauth_registrations AS r WHERE registeredAt <= ?
      AND NOT EXISTS (SELECT 1 FROM oauth_activity WHERE client=r.id)
      AND NOT EXISTS (SELECT 1 FROM oauth_grants WHERE client=r.id)
      AND NOT EXISTS (SELECT 1 FROM oauth_codes WHERE client=r.id AND expires>?)`).run(now - day, now);
  });
  db.transaction(() => {
    if (
      !db.prepare("SELECT 1 FROM pragma_table_info('oauth_registrations') WHERE name='registeredAt'").get()
    ) {
      db.exec('ALTER TABLE oauth_registrations ADD COLUMN registeredAt INTEGER');
    }
    // Give legacy registrations a full grace period.
    db.prepare('UPDATE oauth_registrations SET registeredAt=? WHERE registeredAt IS NULL').run(Date.now());
    if (process.env.FLY_APP_NAME?.endsWith('-staging')) {
      db.exec('CREATE TABLE IF NOT EXISTS oauth_cleanup(name TEXT PRIMARY KEY)');
      if (db.prepare("INSERT OR IGNORE INTO oauth_cleanup VALUES('PAT-432')").run().changes) {
        const removed = db
          .prepare(`DELETE FROM oauth_registrations WHERE name='smoke-test'
          OR EXISTS (SELECT 1 FROM json_each(redirects) WHERE value='https://example.com/cb') RETURNING id`)
          .all() as { id: string }[];
        for (const { id } of removed) {
          db.prepare(
            'DELETE FROM oauth_tokens WHERE grantId IN (SELECT id FROM oauth_grants WHERE client=?)'
          ).run(id);
          db.prepare('DELETE FROM oauth_grants WHERE client=?').run(id);
          db.prepare('DELETE FROM oauth_codes WHERE client=?').run(id);
          db.prepare('DELETE FROM oauth_activity WHERE client=?').run(id);
        }
      }
    }
    expire(Date.now());
  }).immediate();
  const rotate = db.transaction((token: string, client: string, scope?: string) => {
    const now = Date.now();
    const row = db
      .prepare(`SELECT g.id,g.scopes,g.expires,t.kind,t.expires AS until FROM oauth_tokens t JOIN oauth_grants g ON g.id=t.grantId
    WHERE t.hash=? AND g.client=? AND g.owner=? AND g.resource=? AND g.revoked IS NULL AND g.expires>?`)
      .get(digest(token), client, owner, resource, now) as
      | { id: string; scopes: string; expires: number; kind: string; until: number }
      | undefined;
    if (!row) return;
    if (row.kind === 'spent') {
      db.prepare('UPDATE oauth_grants SET revoked=? WHERE id=?').run(now, row.id);
      return;
    }
    if (row.kind !== 'refresh' || row.until <= now || (scope !== undefined && scope !== row.scopes)) return;
    db.prepare("UPDATE oauth_tokens SET kind='spent' WHERE hash=?").run(digest(token));
    return mint(row.id, row.scopes, now, row.expires);
  });
  return {
    resource,
    register(name: string, redirects: string[]) {
      const id = randomUUID();
      db.prepare('INSERT INTO oauth_registrations(id,name,redirects,registeredAt) VALUES(?,?,?,?)').run(
        id,
        name,
        JSON.stringify(redirects),
        Date.now()
      );
      return id;
    },
    rotate: rotate.immediate,
    revoke(token: string, client: string) {
      db.prepare(
        'UPDATE oauth_grants SET revoked=? WHERE owner=? AND resource=? AND client=? AND id=(SELECT grantId FROM oauth_tokens WHERE hash=?) AND revoked IS NULL'
      ).run(Date.now(), owner, resource, client, digest(token));
    },
    apps() {
      const now = Date.now();
      return db
        .prepare(`SELECT g.client AS id,coalesce(a.name,g.client) AS name,a.lastUsed,group_concat(DISTINCT g.scopes) AS scopes
      FROM oauth_grants g LEFT JOIN oauth_activity a ON a.client=g.client AND a.owner=g.owner
      WHERE g.owner=? AND g.resource=? AND g.revoked IS NULL AND g.expires>? AND EXISTS
      (SELECT 1 FROM oauth_tokens t WHERE t.grantId=g.id AND t.kind!='spent' AND t.expires>?)
      GROUP BY g.client ORDER BY a.lastUsed DESC`)
        .all(owner, resource, now, now);
    },
    disconnect: db.transaction((client: string) => {
      db.prepare(
        'UPDATE oauth_grants SET revoked=? WHERE owner=? AND resource=? AND client=? AND revoked IS NULL'
      ).run(Date.now(), owner, resource, client);
      db.prepare('DELETE FROM oauth_codes WHERE owner=? AND client=?').run(owner, client);
    }).immediate,
    client(id: string, redirect: string) {
      expire.immediate(Date.now());
      const registered = db.prepare('SELECT name,redirects FROM oauth_registrations WHERE id=?').get(id) as
        | { name: string; redirects: string }
        | undefined;
      if (registered && JSON.parse(registered.redirects).includes(redirect))
        return { id, name: registered.name, redirect };
      return db.prepare('SELECT * FROM oauth_clients WHERE id=? AND redirect=?').get(id, redirect) as
        | Client
        | undefined;
    },
    issue(client: Client, challenge: string, scopes: Scope[]) {
      db.prepare(
        'INSERT INTO oauth_activity(client,owner,name) VALUES(?,?,?) ON CONFLICT(client,owner) DO UPDATE SET name=excluded.name'
      ).run(client.id, owner, client.name);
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
        .prepare(`SELECT g.client,g.scopes FROM oauth_tokens t JOIN oauth_grants g ON t.grantId=g.id
 WHERE t.hash=? AND t.kind='access' AND t.expires>? AND g.owner=? AND g.resource=? AND g.expires>? AND g.revoked IS NULL`)
        .get(digest(token), now, owner, resource, now) as { client: string; scopes: string } | undefined;
      if (row)
        db.prepare('UPDATE oauth_activity SET lastUsed=? WHERE client=? AND owner=?').run(
          now,
          row.client,
          owner
        );
      return row?.scopes.split(' ') as Scope[] | undefined;
    },
    close: () => db.close()
  };
}
