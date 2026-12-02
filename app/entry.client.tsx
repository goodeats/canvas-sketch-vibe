import { PostHogErrorBoundary, PostHogProvider } from '@posthog/react';
import { resolvePostHogClientConfig } from '@shared/posthog/environment';
import { pageviewAttributionFromSearchParams } from '@shared/posthog/funnel';
import posthog from 'posthog-js';
import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';
import { initBrowserSentry, sentryHydrateErrorHandlers } from '@/lib/sentry';

const posthogConfig = resolvePostHogClientConfig(
  {
    VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN,
    VITE_PUBLIC_POSTHOG_HOST: import.meta.env.VITE_PUBLIC_POSTHOG_HOST,
    VITE_PUBLIC_POSTHOG_ENVIRONMENT: import.meta.env.VITE_PUBLIC_POSTHOG_ENVIRONMENT
  },
  typeof window === 'undefined' ? undefined : { hostname: window.location.hostname }
);

if (!posthogConfig.ok) {
  const message =
    'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN (or POSTHOG_API_KEY at build time) variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once the project token is configured';
  if (import.meta.env.DEV) {
    throw new Error(message);
  }
  console.warn(message);
} else {
  const pageviewAttribution =
    typeof window === 'undefined'
      ? {}
      : pageviewAttributionFromSearchParams(new URLSearchParams(window.location.search));
  // Register environment + campaign query props before the first autocaptured `$pageview`.
  posthog.init(posthogConfig.token, {
    api_host: posthogConfig.host,
    defaults: '2026-08-30',
    loaded: (client) => {
      client.register({ environment: posthogConfig.environment, ...pageviewAttribution });
    }
  });
  posthog.register({ environment: posthogConfig.environment, ...pageviewAttribution });
}

async function hydrate() {
  try {
    await initBrowserSentry();
  } catch {
    // Config fetch / Sentry.init must never block hydration.
  }
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <PostHogProvider client={posthog}>
          <PostHogErrorBoundary>
            <HydratedRouter />
          </PostHogErrorBoundary>
        </PostHogProvider>
      </StrictMode>,
      sentryHydrateErrorHandlers()
    );
  });
}

void hydrate();
