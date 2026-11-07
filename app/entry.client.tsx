import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';
import { initBrowserSentry, sentryHydrateErrorHandlers } from '@/lib/sentry';

async function hydrate() {
  await initBrowserSentry();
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
