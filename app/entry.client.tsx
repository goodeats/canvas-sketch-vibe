import { PostHogErrorBoundary, PostHogProvider } from '@posthog/react';
import posthog from 'posthog-js';
import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';
import { initBrowserSentry, sentryHydrateErrorHandlers } from '@/lib/sentry';

const posthogToken = import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN;
const posthogHost = import.meta.env.VITE_PUBLIC_POSTHOG_HOST;

if (!posthogToken) {
  if (import.meta.env.DEV) {
    throw new Error(
      'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is configured'
    );
  }
} else if (!posthogHost) {
  if (import.meta.env.DEV) {
    throw new Error(
      'VITE_PUBLIC_POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_HOST is configured'
    );
  }
} else {
  posthog.init(posthogToken, {
    api_host: posthogHost,
    defaults: '2026-08-30'
  });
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
