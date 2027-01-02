import type { RootData } from '@app/root';
import { usePostHog } from '@posthog/react';
import { useEffect, useRef } from 'react';
import { Outlet, useRouteLoaderData } from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/** Pathless signed-in shell. URL stays `/new`, `/sketches/:id`, etc. */
export function AppLayout() {
  const posthog = usePostHog();
  const rootData = useRouteLoaderData('root') as RootData | undefined;
  const currentUser = rootData?.currentUser;
  const identifiedUserId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!posthog || !currentUser || identifiedUserId.current === currentUser.id) return;
    if (identifiedUserId.current) posthog.reset();

    posthog.identify(currentUser.id, {
      username: currentUser.username,
      ...(currentUser.name ? { name: currentUser.name } : {}),
      ...(currentUser.email ? { email: currentUser.email } : {})
    });
    identifiedUserId.current = currentUser.id;
  }, [currentUser, posthog]);

  return <Outlet />;
}

export function AppErrorBoundary() {
  return <GeneralErrorBoundary />;
}

export { AppErrorBoundary as ErrorBoundary, AppLayout as default };
