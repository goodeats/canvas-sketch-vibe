import type { ReactElement, ReactNode } from 'react';
import { type ErrorResponse, isRouteErrorResponse, Link, useParams, useRouteError } from 'react-router-dom';
import { Button } from '@/components/ui/button';

type StatusHandler = (info: {
  error: ErrorResponse;
  params: Record<string, string | undefined>;
}) => ReactElement | null;

function getErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}

function formatRouteErrorData(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
    return data.message;
  }
  return 'Error';
}

/** Shared 404/error layout: gallery typography and colours, with a way back to the rolls feed. */
export function GalleryErrorPage({
  status,
  title,
  body,
  backHref = '/rolls',
  backLabel = 'Back to Rolls'
}: {
  status?: number;
  title: string;
  body?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="bg-background flex min-h-[60svh] items-center px-4 py-16 sm:px-6">
      <div className="mx-auto flex w-full max-w-md flex-col items-start gap-4 break-words">
        {status ? (
          <p className="text-brand font-mono text-xs tabular-nums" aria-hidden="true">
            {status}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {body ? <div className="text-muted-foreground text-sm">{body}</div> : null}
        <Button asChild variant="outline" className="min-h-11">
          <Link to={backHref}>{backLabel}</Link>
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
      body={formatRouteErrorData(error.data)}
    />
  ),
  statusHandlers,
  unexpectedErrorHandler = (error) => (
    <GalleryErrorPage title="Something went wrong" body={getErrorMessage(error)} />
  )
}: {
  defaultStatusHandler?: StatusHandler;
  statusHandlers?: Record<number, StatusHandler>;
  unexpectedErrorHandler?: (error: unknown) => ReactElement | null;
}) {
  const error = useRouteError();
  const params = useParams();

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
