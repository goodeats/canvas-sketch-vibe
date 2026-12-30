import { createHmac } from 'node:crypto';
import express, { type Express, type RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { permissions, type Scope } from '../shared/mcp-grants.js';
import { type AuthConfig, equalDigest } from './auth/config.js';
import { authPageHeaders } from './auth/headers.js';
import { metadataResolver, registration } from './oauth-clients.js';
import type { Client, oauthStore } from './oauth-store.js';

type Store = ReturnType<typeof oauthStore>;
const form = express.urlencoded({ extended: false, limit: '8kb' });
const common = z.object({ client_id: z.string(), redirect_uri: z.string(), resource: z.string() });
const authorization = common.extend({
  response_type: z.literal('code'),
  code_challenge_method: z.literal('S256'),
  code_challenge: z.string().regex(/^[\w-]{43}$/),
  state: z.string().optional(),
  scope: z.string().default('read')
});
const exchange = common.extend({
  grant_type: z.literal('authorization_code'),
  code: z.string().regex(/^[\w-]{43}$/),
  code_verifier: z.string().regex(/^[\w.~-]{43,128}$/)
});
const escapeText = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function consent(client: Client, origin: string, requested: string[], csrf: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>Connect Triangle Art</title><style>
 :root{color-scheme:light dark;--border:color-mix(in srgb,CanvasText 18%,transparent);--radius:.6rem}
 body{font:1rem/1.45 system-ui;margin:auto;padding:1.25rem;max-width:28rem;overflow-wrap:anywhere}
 h1{font-size:1.5rem}label{display:flex;gap:.75rem;padding:.8rem 0;border-top:1px solid var(--border)}
 input{width:1.2rem;height:1.2rem;flex:none;accent-color:CanvasText}small{display:block;font-size:.9rem;opacity:.8}
 footer{display:flex;gap:.75rem;margin-top:1rem}button{flex:1;font:inherit;font-weight:600;border:1px solid var(--border);border-radius:var(--radius);background:Canvas;color:CanvasText;min-height:3rem;cursor:pointer}
 button:last-child{background:CanvasText;color:Canvas}</style>
 <main><h1>Connect Triangle Art</h1>
 <p><strong>${escapeText(client.name)}</strong> (${escapeText(new URL(client.redirect).host)}) requests access to your artwork on <strong>${escapeText(origin)}</strong>.</p>
 <form method="post"><input type="hidden" name="csrf" value="${csrf}">
 ${(Object.keys(permissions) as Scope[])
   .map(
     (
       scope
     ) => `<label><input type="checkbox" name="scope" value="${scope}" ${scope === 'read' ? 'checked disabled' : requested.includes(scope) ? '' : 'disabled'}>
 <span><strong>${scope}</strong>${scope === 'read' ? ' (required)' : requested.includes(scope) ? '' : ' (not requested)'}<small>${permissions[scope]}</small></span></label>`
   )
   .join('')}
 <footer><button name="decision" value="deny">Deny</button><button name="decision" value="approve">Approve</button></footer></form></main></html>`;
}

export function mountToken(app: Express, store: Store) {
  const limit = rateLimit({
    windowMs: 60000,
    limit: 10,
    keyGenerator: (req) =>
      ipKeyGenerator(
        (app.get('trust proxy') && req.get('fly-client-ip')) || req.socket.remoteAddress || 'unknown'
      ),
    message: { error: 'too_many_requests' }
  });
  app.post('/oauth/register', limit, express.json({ limit: '16kb' }), (req, res) => {
    const result = registration.safeParse(req.body);
    if (!result.success)
      return res.status(400).json({
        error: result.error.issues.some((i) => i.path[0] === 'redirect_uris')
          ? 'invalid_redirect_uri'
          : 'invalid_client_metadata'
      });
    const data = result.data;
    const client_id = store.register(
      data.client_name ?? new URL(data.redirect_uris[0]).host,
      data.redirect_uris
    );
    return res
      .status(201)
      .set('Cache-Control', 'no-store')
      .json({ ...data, client_id });
  });
  app.post('/oauth/revoke', form, (req, res) => {
    const body = z.object({ client_id: z.string().min(1), token: z.string().min(1) }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: 'invalid_request' });
    store.revoke(body.data.token, body.data.client_id);
    return res.status(200).end();
  });
  app.post('/oauth/token', form, (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.body?.grant_type === 'refresh_token') {
      const body = z
        .object({
          client_id: z.string(),
          refresh_token: z.string(),
          resource: z.string().optional(),
          scope: z.string().optional()
        })
        .safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: 'invalid_request' });
      const p = body.data;
      const tokens =
        (p.resource === undefined || p.resource === store.resource) &&
        store.rotate(p.refresh_token, p.client_id, p.scope);
      return tokens ? res.json(tokens) : res.status(400).json({ error: 'invalid_grant' });
    }
    const parsed = exchange.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_request' });
    const p = parsed.data;
    const tokens =
      p.resource === store.resource &&
      // The single-use code already binds the resolved client and exact redirect.
      store.exchange(p.code, p.client_id, p.redirect_uri, p.code_verifier);
    return tokens ? res.json(tokens) : res.status(400).json({ error: 'invalid_grant' });
  });
}

export function mountConsent(app: Express, store: Store, auth: AuthConfig, owner: RequestHandler) {
  const resolve = metadataResolver();
  const handle: RequestHandler = async (req, res) => {
    res.set(authPageHeaders);
    const parsed = authorization.safeParse(req.query);
    if (!parsed.success) return res.sendStatus(400);
    const p = parsed.data;
    const client = store.client(p.client_id, p.redirect_uri) ?? (await resolve(p.client_id, p.redirect_uri));
    const requested = p.scope.split(' ');
    if (
      !client ||
      p.resource !== store.resource ||
      !requested.includes('read') ||
      requested.some((s) => !Object.hasOwn(permissions, s))
    )
      return res.sendStatus(400);
    const csrf = createHmac('sha256', auth.sessionSecret)
      .update(JSON.stringify(['consent', req.session?.sessionId, req.originalUrl, client.name]))
      .digest('base64url');
    if (req.method !== 'POST')
      return res
        .set(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
        )
        .send(consent(client, auth.appOrigin, requested, csrf));
    if (typeof req.body?.csrf !== 'string' || !equalDigest(req.body.csrf, csrf)) return res.sendStatus(403);
    const target = new URL(client.redirect);
    if (p.state !== undefined) target.searchParams.set('state', p.state);
    if (req.body.decision === 'deny') target.searchParams.set('error', 'access_denied');
    else if (req.body.decision === 'approve') {
      const selected = new Set<string>(['read', ...[req.body.scope ?? []].flat()]);
      if ([...selected].some((s) => !requested.includes(s))) return res.sendStatus(400);
      target.searchParams.set('code', store.issue(client, p.code_challenge, [...selected] as Scope[]));
    } else return res.sendStatus(400);
    return res.redirect(303, target.href);
  };
  app.get('/oauth/authorize', owner, handle);
  app.post('/oauth/authorize', owner, form, handle);
}
