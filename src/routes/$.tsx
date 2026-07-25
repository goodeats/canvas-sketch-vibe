import { Link, useLocation } from 'react-router-dom';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/** Epic-style splat: unknown URLs throw 404 so this route's ErrorBoundary renders inside the root Outlet. */
export function splatLoader() {
  throw new Response('Not found', { status: 404 });
}

export function SplatErrorBoundary() {
  const location = useLocation();

  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">We can&apos;t find this page:</h1>
              <pre className="text-muted-foreground whitespace-pre-wrap break-all text-base">
                {location.pathname}
              </pre>
            </div>
            <Link to="/" className="underline">
              Back to home
            </Link>
          </div>
        ),
      }}
    />
  );
}

/** Due to the loader, this component should never render; keep as a safety net. */
export function SplatRoute() {
  return <SplatErrorBoundary />;
}
