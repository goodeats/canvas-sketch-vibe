import { PostHogErrorBoundary, PostHogProvider } from '@posthog/react';
import { resolveBrowserPostHogBoot } from '@shared/posthog/client-boot';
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

const posthogBoot = resolveBrowserPostHogBoot(posthogConfig);
if (!posthogBoot.init) {
  // Missing token: warn and continue. Never throw — local `npm run dev` must hydrate.
  console.warn(posthogBoot.message);
} else {
  const pageviewAttribution =
    typeof window === 'undefined'
      ? {}
      : pageviewAttributionFromSearchParams(new URLSearchParams(window.location.search));
  // Register environment + campaign query props before the first autocaptured `$pageview`.
  posthog.init(posthogBoot.token, {
    api_host: posthogBoot.host,
    defaults: '2026-08-30',
    loaded: (client) => {
      client.register({ environment: posthogBoot.environment, ...pageviewAttribution });
    }
  });
  posthog.register({ environment: posthogBoot.environment, ...pageviewAttribution });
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
