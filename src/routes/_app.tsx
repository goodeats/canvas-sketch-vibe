import { Outlet } from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/** Pathless signed-in shell. URL stays `/new`, `/sketches/:id`, etc. */
export function AppLayout() {
  return <Outlet />;
}

export function AppErrorBoundary() {
  return <GeneralErrorBoundary />;
}

export { AppErrorBoundary as ErrorBoundary, AppLayout as default };
