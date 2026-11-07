import * as Sentry from '@sentry/react';
import type { PublicSentryConfig } from '@shared/sentry/config';
import { scrubSentryEvent } from '@shared/sentry/scrub';
import type { HydrationOptions } from 'react-dom/client';

async function loadPublicConfig(): Promise<PublicSentryConfig | null> {
  try {
    const response = await fetch('/sentry-config', { cache: 'no-store' });
    if (!response.ok) return null;
    return (await response.json()) as PublicSentryConfig;
  } catch {
    return null;
  }
}

export async function initBrowserSentry(): Promise<boolean> {
  const config = await loadPublicConfig();
  if (!config?.dsn) return false;

  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    release: config.release ?? undefined,
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: {
        deny: ['code', 'state', 'error', 'access_token', 'refresh_token', 'id_token', 'token']
      }
    },
    beforeSend: (event) => scrubSentryEvent(event)
  });

  return true;
}

export function sentryHydrateErrorHandlers(): HydrationOptions {
  return {
    onUncaughtError: Sentry.reactErrorHandler(),
    onCaughtError: Sentry.reactErrorHandler(),
    onRecoverableError: Sentry.reactErrorHandler()
  };
}
