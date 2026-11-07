import { Outlet } from 'react-router-dom';
import { GeneralErrorBoundary } from '@/components/error-boundary';

export function RootLayout() {
  return <Outlet />;
}

export function RootErrorBoundary() {
  return <GeneralErrorBoundary />;
}

export { RootErrorBoundary as ErrorBoundary, RootLayout as default };
