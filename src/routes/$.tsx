import { useLocation } from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Page not found');
}

/** Epic-style splat: unknown URLs throw 404 so this route's ErrorBoundary renders inside the root Outlet. */
export function splatLoader() {
  throw new Response('Not found', { status: 404 });
}

function NotFoundMessage({ pathname }: { pathname: string }) {
  return (
    <GalleryErrorPage
      status={404}
      title="We can't find this page"
      body={
        <div className="flex flex-col gap-2">
          <p>The link may be broken, or the page may have moved.</p>
          <pre className="bg-muted/60 text-foreground overflow-x-auto rounded-md px-3 py-2 font-mono text-xs whitespace-pre-wrap break-all">
            {pathname}
          </pre>
        </div>
      }
    />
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

  return <NotFoundMessage pathname={location.pathname} />;
}

export { SplatErrorBoundary as ErrorBoundary, splatLoader as loader };
export default SplatRoute;
