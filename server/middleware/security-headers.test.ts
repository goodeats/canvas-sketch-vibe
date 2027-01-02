import assert from 'node:assert/strict';
import type { AddressInfo, Server } from 'node:net';
import express from 'express';
import { afterEach, describe, it } from 'vitest';
import { PRODUCTION_CONTENT_SECURITY_POLICY, securityHeaders } from './security-headers.js';

/** Pin the hosted / local default policy so a silent CSP change fails CI. */
const LOCKED_PRODUCTION_CSP =
  "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline' https://us-assets.i.posthog.com https://eu-assets.i.posthog.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com";

describe('security headers CSP (PAT-448)', () => {
  let server: Server | undefined;

  afterEach(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
    server = undefined;
  });

  it('keeps the production Content-Security-Policy string unchanged', () => {
    assert.equal(PRODUCTION_CONTENT_SECURITY_POLICY, LOCKED_PRODUCTION_CSP);
    assert.doesNotMatch(PRODUCTION_CONTENT_SECURITY_POLICY, /24678/);
    assert.doesNotMatch(PRODUCTION_CONTENT_SECURITY_POLICY, /ws:/);
  });

  it('applies that same production policy on responses in any NODE_ENV', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const app = express();
      app.use(securityHeaders);
      app.get('/probe', (_request, response) => {
        response.status(200).send('ok');
      });
      const base = await new Promise<string>((resolve, reject) => {
        server = app.listen(0, '127.0.0.1', () => {
          const address = server?.address();
          if (!address || typeof address === 'string') {
            reject(new Error('expected AddressInfo from listen'));
            return;
          }
          resolve(`http://127.0.0.1:${(address as AddressInfo).port}`);
        });
      });
      const response = await fetch(`${base}/probe`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-security-policy'), LOCKED_PRODUCTION_CSP);
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
