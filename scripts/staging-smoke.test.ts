import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';

const script = new URL('./staging-smoke.sh', import.meta.url).pathname;
const sha = 'abc123def456abc123def456abc123def456abcd';
const dsn = 'https://secret-dsn.ingest.example/1';
const cookie = 'session=super-secret-cookie';

function listen(handler) {
  const server = createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

function run(url, extra = {}) {
  return new Promise((resolve) => {
    execFile(
      'bash',
      [script],
      {
        env: {
          ...process.env,
          STAGING_SMOKE_URL: url,
          STAGING_SMOKE_SHA: sha,
          STAGING_SMOKE_ALLOW_ANY_HOST: '1',
          STAGING_SMOKE_DEADLINE_SEC: '30',
          STAGING_SMOKE_INTERVAL_SEC: '5',
          ...extra
        }
      },
      (error, stdout, stderr) => {
        resolve({
          code: error ? (error.code ?? 1) : 0,
          stdout: String(stdout),
          stderr: String(stderr),
          ms: Date.now()
        });
      }
    );
  });
}

function healthy(request, response) {
  const url = new URL(request.url, 'http://127.0.0.1');
  if (request.method === 'GET' && url.pathname === '/healthz') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ok: true, commit: sha }));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/login') {
    response.writeHead(200, {
      'content-type': 'text/html',
      'content-security-policy': "default-src 'none'"
    });
    response.end('<html>Sign in</html>');
    return;
  }
  if (request.method === 'POST' && url.pathname === '/mcp') {
    response.writeHead(401, { 'WWW-Authenticate': 'Bearer', 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/sentry-config') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ dsn, environment: 'staging', release: sha }));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/debug-sentry') {
    response.writeHead(404);
    response.end();
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/sketches') {
    response.writeHead(403, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'Cross-origin request blocked' }));
    return;
  }
  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/rolls')) {
    const next = encodeURIComponent(url.pathname);
    response.writeHead(303, { location: `/login?next=${next}` });
    response.end();
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/rolls') {
    response.writeHead(401, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'Sign in required', login: '/login' }));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/sw.js') {
    response.writeHead(200, { 'content-type': 'text/javascript' });
    response.end('const CACHE = "traingles-shell-v1";');
    return;
  }
  if (request.method === 'GET' && url.pathname === '/manifest.webmanifest') {
    response.writeHead(200, { 'content-type': 'application/manifest+json' });
    response.end(JSON.stringify({ name: 'trAIngles', start_url: '/' }));
    return;
  }
  response.writeHead(500);
  response.end('unexpected');
}

describe('staging smoke', () => {
  it('passes a healthy staging contract and does not print the DSN', async () => {
    const { server, url } = await listen(healthy);
    try {
      const started = Date.now();
      const result = await run(url, {
        STAGING_SMOKE_DEADLINE_SEC: '5',
        STAGING_SMOKE_INTERVAL_SEC: '1',
        // Ensure authenticated MCP smoke is skipped (secret not configured yet).
        MCP_SMOKE_TOKEN_STAGING: ''
      });
      expect(result.code, result.stdout + result.stderr).toBe(0);
      expect(result.stdout).toContain('staging smoke passed');
      expect(result.stdout).toContain('environment=staging');
      expect(result.stdout + result.stderr).toContain('MCP_SMOKE_TOKEN_STAGING');
      expect(result.stdout + result.stderr).toContain('skipping');
      expect(result.stdout + result.stderr).not.toContain('secret-dsn');
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      server.close();
    }
  });

  it('fails immediately when the target commit breaks a contract', async () => {
    const { server, url } = await listen((request, response) => {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'GET' && path === '/healthz') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ ok: true, commit: sha }));
        return;
      }
      if (request.method === 'GET' && path === '/login') {
        response.writeHead(302, { location: '/somewhere' });
        response.end();
        return;
      }
      healthy(request, response);
    });
    try {
      const started = Date.now();
      const result = await run(url);
      expect(result.code).not.toBe(0);
      expect(result.stderr + result.stdout).toContain('GET /login');
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      server.close();
    }
  });

  it('retries until healthz serves the commit', async () => {
    let hits = 0;
    const { server, url } = await listen((request, response) => {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'GET' && path === '/healthz') {
        hits += 1;
        const commit = hits < 3 ? 'old' : sha;
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ ok: true, commit }));
        return;
      }
      healthy(request, response);
    });
    try {
      const result = await run(url, { STAGING_SMOKE_DEADLINE_SEC: '8', STAGING_SMOKE_INTERVAL_SEC: '1' });
      expect(result.code, result.stdout + result.stderr).toBe(0);
      expect(hits).toBeGreaterThanOrEqual(3);
    } finally {
      server.close();
    }
  });

  it('fails when the commit never arrives, and refuses fly.dev', async () => {
    const { server, url } = await listen((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true, commit: 'other' }));
    });
    try {
      const waited = await run(url, { STAGING_SMOKE_DEADLINE_SEC: '2', STAGING_SMOKE_INTERVAL_SEC: '1' });
      expect(waited.code).not.toBe(0);
      expect(waited.stdout + waited.stderr).toContain('did not see');
    } finally {
      server.close();
    }

    const refused = await run('https://canvas-sketch-vibe-staging.fly.dev', {
      STAGING_SMOKE_ALLOW_ANY_HOST: '1',
      STAGING_SMOKE_DEADLINE_SEC: '5'
    });
    expect(refused.code).not.toBe(0);
    expect(refused.stdout + refused.stderr).toContain('fly.dev');
  });

  it('fails when login omits Content-Security-Policy', async () => {
    const { server, url } = await listen((request, response) => {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'GET' && path === '/login') {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end('<html>Sign in</html>');
        return;
      }
      healthy(request, response);
    });
    try {
      const started = Date.now();
      const result = await run(url, { STAGING_SMOKE_DEADLINE_SEC: '5', STAGING_SMOKE_INTERVAL_SEC: '1' });
      expect(result.code).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('Content-Security-Policy');
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      server.close();
    }
  });

  it('fails when the service worker redirects to login', async () => {
    const { server, url } = await listen((request, response) => {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'GET' && path === '/sw.js') {
        response.writeHead(303, { location: '/login?next=%2Fsw.js' });
        response.end('See Other');
        return;
      }
      healthy(request, response);
    });
    try {
      const started = Date.now();
      const result = await run(url, { STAGING_SMOKE_DEADLINE_SEC: '5', STAGING_SMOKE_INTERVAL_SEC: '1' });
      expect(result.code).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('GET /sw.js');
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      server.close();
    }
  });

  it('fails a cross-site 403 that sets a cookie, without printing the cookie', async () => {
    const { server, url } = await listen((request, response) => {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'POST' && path === '/api/sketches') {
        response.writeHead(403, { 'set-cookie': cookie });
        response.end('nope');
        return;
      }
      healthy(request, response);
    });
    try {
      const result = await run(url, { STAGING_SMOKE_DEADLINE_SEC: '5', STAGING_SMOKE_INTERVAL_SEC: '1' });
      expect(result.code).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('set a cookie');
      expect(result.stdout + result.stderr).not.toContain('super-secret-cookie');
    } finally {
      server.close();
    }
  });
});
