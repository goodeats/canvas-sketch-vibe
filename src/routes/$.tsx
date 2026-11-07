import { Link, useLocation } from 'react-router-dom';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/** Epic-style splat: unknown URLs throw 404 so this route's ErrorBoundary renders inside the root Outlet. */
export function splatLoader() {
  throw new Response('Not found', { status: 404 });
}

function NotFoundMessage({ pathname }: { pathname: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">We can&apos;t find this page:</h1>
        <pre className="text-muted-foreground whitespace-pre-wrap break-all text-base">{pathname}</pre>
      </div>
      <Link to="/" className="underline">
        Back to home
      </Link>
    </div>
  );
}

export function SplatErrorBoundary() {
  const location = useLocation();

  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => <NotFoundMessage pathname={location.pathname} />
      }}
    />
  );
}

/** Due to the loader, this should never render; static fallback avoids useRouteError outside an error boundary. */
export function SplatRoute() {
  const location = useLocation();

  return (
    <div className="container flex items-center justify-center p-20 text-center break-all">
      <NotFoundMessage pathname={location.pathname} />
    </div>
  );
}

export { SplatErrorBoundary as ErrorBoundary, splatLoader as loader };
export default SplatRoute;
