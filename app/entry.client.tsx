import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';
import { initBrowserSentry, sentryHydrateErrorHandlers } from '@/lib/sentry';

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
        <HydratedRouter />
      </StrictMode>,
      sentryHydrateErrorHandlers()
    );
  });
}

void hydrate();
