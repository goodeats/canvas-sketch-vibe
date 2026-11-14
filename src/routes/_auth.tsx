import { Outlet } from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/**
 * Pathless login shell. Express still owns `/login`, `/auth/github`, and `/logout`
 * (PAT-109 moves those into children of this layout).
 */
export function AuthLayout() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center p-6">
      <Outlet />
    </div>
  );
}

export function AuthErrorBoundary() {
  return <GeneralErrorBoundary />;
}

export { AuthErrorBoundary as ErrorBoundary, AuthLayout as default };
