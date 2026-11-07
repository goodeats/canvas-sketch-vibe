import type { DataCollection, ErrorEvent, EventHint, Transport } from '@sentry/core';
import * as Sentry from '@sentry/node';
import type { Express, Request, Response } from 'express';
import {
  publicSentryConfig,
  sentryDsn,
  sentryEnvironment,
  sentryProbeEnabled,
  sentryRelease
} from '../shared/sentry/config.js';
import { scrubSentryBreadcrumb, scrubSentryEvent } from '../shared/sentry/scrub.js';
import { equalDigest } from './auth/config.js';

export const SENTRY_PROBE_MESSAGE = 'Sentry probe';

const sentryDataCollection: DataCollection = {
  userInfo: false,
  cookies: false,
  httpBodies: [],
  urlQueryParams: { deny: ['code', 'state', 'error', 'access_token', 'refresh_token', 'id_token', 'token'] },
  httpHeaders: {
    request: {
      deny: [
        'authorization',
        'cookie',
        'set-cookie',
        'proxy-authorization',
        'x-csrf-token',
        'x-sentry-probe-token'
      ]
    },
    response: false
  },
  mcp: { inputs: false, outputs: false },
  stackFrameVariables: false
};

export function shouldHandleExpressError(error: {
  status?: number | string;
  statusCode?: number | string;
  status_code?: number | string;
  output?: { statusCode?: number | string };
}): boolean {
  const raw = error.status ?? error.statusCode ?? error.status_code ?? error.output?.statusCode;
  const status = Number(raw);
  if (Number.isFinite(status) && status > 0) return status >= 500;
  return true;
}

function beforeSend(event: ErrorEvent, _hint: EventHint): ErrorEvent | null {
  return scrubSentryEvent(event);
}

export type InitSentryOptions = {
  env?: NodeJS.ProcessEnv;
  transport?: (options: { url: string }) => Transport;
};

let initialized = false;

export function initSentry(options: InitSentryOptions = {}): boolean {
  if (initialized) return Sentry.isEnabled();

  const env = options.env ?? process.env;
  const dsn = sentryDsn(env);
  if (!dsn) return false;

  const environment = sentryEnvironment(env);
  const release = sentryRelease(env);
  initialized = true;

  Sentry.init({
    dsn,
    environment,
    release,
    enabled: true,
    tracesSampleRate: 0,
    enableOpenTelemetrySetup: false,
    includeLocalVariables: false,
    dataCollection: sentryDataCollection,
    beforeSend,
    beforeBreadcrumb: (breadcrumb) => scrubSentryBreadcrumb(breadcrumb),
    transport: options.transport,
    integrations(defaults) {
      return defaults.map((integration) =>
        integration.name === 'Express'
          ? Sentry.expressIntegration({ shouldHandleError: shouldHandleExpressError })
          : integration
      );
    }
  });

  return true;
}

export async function closeSentry(): Promise<void> {
  await Sentry.close(0);
  initialized = false;
}

function parseBearer(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match?.[1];
}

function probeAuthorized(request: Request, expected: string): boolean {
  const provided = parseBearer(request.get('authorization'));
  return Boolean(provided && equalDigest(provided, expected));
}

export function mountSentryPublicRoutes(app: Express, env: NodeJS.ProcessEnv = process.env): void {
  app.get('/sentry-config', (_request, response) => {
    response.set('cache-control', 'no-store');
    response.json(publicSentryConfig(env));
  });

  app.get('/debug-sentry', (request: Request, response: Response) => {
    if (!sentryProbeEnabled(env)) {
      response.status(404).end();
      return;
    }

    const token = env.SENTRY_PROBE_TOKEN as string;
    if (!probeAuthorized(request, token)) {
      response.status(401).json({ error: 'Unauthorized' });
      return;
    }

    Sentry.captureException(new Error(SENTRY_PROBE_MESSAGE));
    void Sentry.flush(2000).then((flushed) => {
      if (response.headersSent) return;
      response.json({
        ok: true,
        flushed,
        environment: sentryEnvironment(env),
        release: sentryRelease(env) ?? null
      });
    });
  });
}
