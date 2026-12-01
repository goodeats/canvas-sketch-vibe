import { PostHogErrorBoundary, PostHogProvider } from '@posthog/react';
import { resolvePostHogClientConfig } from '@shared/posthog/environment';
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
  const variable =
    posthogConfig.missing === 'token' ? 'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN' : 'VITE_PUBLIC_POSTHOG_HOST';
  const message = `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`;
  if (import.meta.env.DEV) {
    throw new Error(message);
  }
  console.warn(message);
} else {
  posthog.init(posthogConfig.token, {
    api_host: posthogConfig.host,
    defaults: '2026-08-30'
  });
  posthog.register({ environment: posthogConfig.environment });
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
