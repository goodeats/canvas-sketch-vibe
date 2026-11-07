import * as Sentry from '@sentry/react';
import type { PublicSentryConfig } from '@shared/sentry/config';
import { scrubSentryBreadcrumb, scrubSentryEvent } from '@shared/sentry/scrub';
import type { HydrationOptions } from 'react-dom/client';

export const SENTRY_CONFIG_FETCH_TIMEOUT_MS = 1500;

async function loadPublicConfig(): Promise<PublicSentryConfig | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SENTRY_CONFIG_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch('/sentry-config', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) return null;
    return (await response.json()) as PublicSentryConfig;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function initBrowserSentry(): Promise<boolean> {
  try {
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
      beforeSend: (event) => scrubSentryEvent(event),
      beforeBreadcrumb: (breadcrumb) => scrubSentryBreadcrumb(breadcrumb)
    });

    return true;
  } catch {
    return false;
  }
}

export function sentryHydrateErrorHandlers(): HydrationOptions {
  return {
    onUncaughtError: Sentry.reactErrorHandler(),
    onCaughtError: Sentry.reactErrorHandler(),
    onRecoverableError: Sentry.reactErrorHandler()
  };
}
