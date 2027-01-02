import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { type AuthConfig, readAuthConfig } from './auth/config.js';
import { signedIn } from './auth/flow.js';
import { readOriginConfig } from './auth/origins.js';
import { stagingTestArtDbPath, stagingTestLoginEnabled } from './auth/staging-test-login.js';
import { AppError, getErrorMessage, getErrorStatus } from './errors.js';
import { mountMcp } from './mcp-route.js';
import { authGate } from './middleware/auth-gate.js';
import { originGuard } from './middleware/origin-guard.js';
import { workLimit } from './middleware/rate-limit.js';
import { securityHeaders } from './middleware/security-headers.js';
import { mountOAuthDiscovery } from './oauth-discovery.js';
import { mountConsent } from './oauth-routes.js';
import { type AppStore, openAppStore } from './persistence/index.js';
import { mountRegistry } from './registry-route.js';
import { mountGoRoutes } from './routes/go-routes.js';
import { mountSentryHookRoutes } from './routes/sentry-hook-routes.js';
import { mountSentryPublicRoutes } from './sentry.js';

export type App = express.Express & {
  closeMcp: () => Promise<void>;
  closeStore: () => void;
  store: AppStore;
  /** Isolated art DB for the staging test user when that login is enabled (PAT-440). */
  stagingTestStore?: AppStore;
  authConfig: AuthConfig | undefined;
  fetchImpl: typeof fetch;
};

/** Resource routes in app/routes.ts. Keep this list in step with that file. */
function isReactRouterApi(pathname: string): boolean {
  if (
    pathname === '/api/backup/art.sqlite' ||
    pathname === '/api/recipes' ||
    pathname === '/api/rolls' ||
    /^\/api\/batches(?:\/[^/]+(?:\/(?:rolls|triage))?)?$/.test(pathname) ||
    pathname === '/api/saved-designs' ||
    pathname === '/api/lab/export' ||
    pathname === '/api/lab/normalize-image' ||
    pathname === '/api/generation/models' ||
    pathname === '/api/generation/credits' ||
    pathname === '/api/generation/library' ||
    pathname === '/api/generation/images' ||
    pathname === '/api/sketches'
  ) {
    return true;
  }
  if (/^\/api\/rolls\/[^/]+(\.(png|svg|webp|jpg|json))?$/.test(pathname)) return true;
  if (/^\/api\/rolls\/[^/]+\/(star|thread|reroll|share|triage)$/.test(pathname)) return true;
  if (/^\/api\/saved-designs\/[^/]+$/.test(pathname)) return true;
  if (/^\/api\/saved-designs\/[^/]+\/apply$/.test(pathname)) return true;
  if (/^\/api\/generation\/library\/assets\/[^/]+$/.test(pathname)) return true;
  if (/^\/api\/generation\/library\/[^/]+$/.test(pathname)) return true;
  if (/^\/api\/sketches\/[^/]+\/duplicate$/.test(pathname)) return true;
  if (/^\/api\/sketches\/[^/]+\/rename$/.test(pathname)) return true;
  if (/^\/api\/sketches\/[^/]+\/assets\/from-library\/[^/]+$/.test(pathname)) return true;
  if (/^\/api\/sketches\/[^/]+\/assets\/[^/]+$/.test(pathname)) return true;
  if (/^\/api\/sketches\/[^/]+\/assets$/.test(pathname)) return true;
  return /^\/api\/sketches\/[^/]+$/.test(pathname);
}

function fullPath(request: { baseUrl: string; path: string }): string {
  return `${request.baseUrl}${request.path}`;
}

export type CreateAppOptions = {
  fetch?: typeof fetch;
  /** Vite (dev) or other middleware that must run before the GitHub gate, e.g. HMR modules. */
  beforeAuth?: RequestHandler[];
  /** Static assets and the React Router request handler. Mounted last. */
  afterRoutes?: RequestHandler[];
};

export function createApp(options: CreateAppOptions = {}): App {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const projectRoot = path.resolve(__dirname, '..');
  const isProduction = process.env.NODE_ENV === 'production';
  // Fly terminates TLS and may prepend more than one X-Forwarded-* hop. Trust the proxy so
  // req.secure / req.protocol / req.ip / req.hostname are the client's, not the Fly edge.
  // Set before any middleware that reads those (cookies, Origin, rate limit).
  if (isProduction) app.set('trust proxy', true);

  // Before auth so Fly health checks and deploy smoke tests need no credentials.
  app.get('/healthz', (_request, response) => {
    response.json({ ok: true, commit: process.env.COMMIT_SHA ?? 'dev' });
  });

  // Public Sentry config (DSN is a public key) and optional staging probe. Before the GitHub gate.
  mountSentryPublicRoutes(app);

  // Signed Sentry webhook. Before express.json() (raw body) and before the auth/origin gates.
  mountSentryHookRoutes(app, { fetchImpl: options.fetch ?? fetch });

  // Remote MCP is Bearer-auth'd, not the browser session. Mount before the gate so /mcp never redirects.
  const auth = readAuthConfig(process.env, isProduction);
  const store = openAppStore();
  const stagingTestStore = stagingTestLoginEnabled(process.env)
    ? openAppStore(stagingTestArtDbPath(process.env))
    : undefined;
  const origins = readOriginConfig(process.env, isProduction);
  mountOAuthDiscovery(app, origins.appOrigin);
  const batches = workLimit();
  const mcp = mountMcp(app, origins.appOrigin, batches, auth);

  // Private shadcn registry (@traingles). Bearer-only; before the GitHub gate so the CLI gets 401 JSON, not a login redirect.
  mountRegistry(app, projectRoot);

  // After /healthz, Sentry public GETs, /mcp, and /r so those contracts stay unchanged. Covers route actions, /api, and auth POSTs.
  app.use(['/api/mcp-token', '/settings/mcp', '/settings/mcp.data'], (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  app.use(originGuard(origins));

  for (const middleware of options.beforeAuth ?? []) {
    app.use(middleware);
  }

  const fetchImpl = options.fetch ?? fetch;

  // Public storefront click-out. Needs the store; stays before the GitHub gate so ads can hit it signed-out.
  mountGoRoutes(app, store);

  if (auth) {
    app.use(
      authGate({
        store,
        config: auth,
        secureCookies: isProduction
      })
    );
  }

  if (auth) {
    const requireOwner: RequestHandler = (req, res, next) => {
      const owner = store.auth.findConnection('github', auth.allowedGitHubUserId);
      if (!owner || signedIn(store, req.session)?.userId !== owner.userId) return res.sendStatus(403);
      next();
    };
    if (mcp.oauth) mountConsent(app, mcp.oauth, auth, requireOwner);
    app.post('/api/mcp-token/:action', express.json({ limit: '4kb' }), requireOwner, mcp.manage);
  }
  const caller = (req: express.Request) => auth && signedIn(store, req.session)?.userId;
  app.post('/api/batches', batches.middleware(caller));
  app.post('/api/generation/images', workLimit().middleware(caller));
  // Leave React Router resource routes unread by express.json() so their POST bodies stay readable.
  // Every other /api path is a JSON 404 before the SPA handler. All /api resources are RR now.
  app.use((request, response, next) => {
    if (isReactRouterApi(fullPath(request))) {
      next();
      return;
    }
    express.json()(request, response, next);
  });
  app.use('/api', (request, response, next) => {
    if (isReactRouterApi(fullPath(request))) {
      next();
      return;
    }
    response.status(404).json({ message: 'Not found.' });
  });
  app.use('/sketches/assets', express.static(path.join(projectRoot, 'sketches', 'assets')));

  for (const middleware of options.afterRoutes ?? []) {
    app.use(middleware);
  }

  const unexpectedError: ErrorRequestHandler = (error, _request, response, next) => {
    // Leave parser and other expected HTTP errors to their existing handlers.
    if (
      response.headersSent ||
      (!(error instanceof AppError) && error?.status >= 400 && error.status < 500)
    ) {
      next(error);
      return;
    }
    response
      .status(getErrorStatus(error))
      .json({ message: getErrorMessage(error, 'Internal server error.') });
  };
  app.use(unexpectedError);

  return Object.assign(app, {
    store,
    stagingTestStore,
    authConfig: auth,
    fetchImpl,
    closeMcp: () => mcp.close(),
    closeStore: () => {
      store.close();
      stagingTestStore?.close();
    }
  });
}
