import type { RootData } from '@app/root';
import type { ReactElement, ReactNode } from 'react';
import { useContext, useEffect } from 'react';
import {
  type ErrorResponse,
  isRouteErrorResponse,
  Link,
  UNSAFE_DataRouterStateContext,
  useLocation,
  useParams,
  useRouteError
} from 'react-router';
import { Button } from '@/components/ui/button';
import { signInHref } from '@/lib/sign-in';

type StatusHandler = (info: {
  error: ErrorResponse;
  params: Record<string, string | undefined>;
}) => ReactElement | null;

/**
 * `useRouteLoaderData` throws outside a data router (Storybook MemoryRouter).
 * When the root loader itself failed, loader data is missing — treat that the
 * same as unknown auth and fall back to the public sign-in destination.
 */
function useOptionalRootData(): RootData | undefined {
  const state = useContext(UNSAFE_DataRouterStateContext);
  if (!state) return undefined;
  return state.loaderData.root as RootData | undefined;
}

export function GalleryErrorPage({
  status,
  title,
  body,
  backHref,
  backLabel
}: {
  status?: number;
  title: string;
  body?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  const root = useOptionalRootData();
  const signedOut = !root || (root.authEnabled && !root.currentUser);
  return (
    <div className="bg-background flex min-h-[100svh] items-center px-4 py-16 sm:px-6">
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center gap-5 break-words">
        {status ? (
          <p className="text-brand font-mono text-lg tabular-nums" aria-hidden="true">
            {status}
          </p>
        ) : null}
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">{title}</h1>
        {body ? <div className="text-muted-foreground text-base leading-relaxed w-full">{body}</div> : null}
        <Button asChild variant="outline" className="min-h-11">
          {signedOut || status === 401 ? (
            <a href={status === 401 ? backHref : '/login'}>Go to sign in</a>
          ) : (
            <Link to={backHref ?? '/rolls'}>{backLabel ?? 'Back to Rolls'}</Link>
          )}
        </Button>
      </div>
    </div>
  );
}

export function GeneralErrorBoundary({
  defaultStatusHandler = ({ error }) => (
    <GalleryErrorPage
      status={error.status}
      title={error.status === 404 ? "We can't find this page" : 'Something went wrong'}
      body={
        error.status === 404
          ? 'The link may be broken, or the page may have moved.'
          : 'Please try again in a moment.'
      }
    />
  ),
  statusHandlers,
  unexpectedErrorHandler = () => (
    <GalleryErrorPage title="Something went wrong" body="Please try again in a moment." />
  )
}: {
  defaultStatusHandler?: StatusHandler;
  statusHandlers?: Record<number, StatusHandler>;
  unexpectedErrorHandler?: (error: unknown) => ReactElement | null;
}) {
  const error = useRouteError();
  const params = useParams();
  const location = useLocation();
  const unauthorized = (isRouteErrorResponse(error) || error instanceof Response) && error.status === 401;
  const login = signInHref(location);
  useEffect(() => {
    if (unauthorized && login !== '/login') window.location.replace(login);
  }, [unauthorized, login]);
  if (unauthorized)
    return (
      <GalleryErrorPage status={401} title="Please sign in" backHref={login} backLabel="Go to sign in" />
    );

  if (typeof document !== 'undefined') {
    console.error(error);
  }

  return (
    <div className="break-words">
      {isRouteErrorResponse(error)
        ? (statusHandlers?.[error.status] ?? defaultStatusHandler)({ error, params })
        : unexpectedErrorHandler(error)}
    </div>
  );
}
