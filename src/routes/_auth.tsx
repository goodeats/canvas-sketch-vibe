import { authPageHeaders } from '@shared/auth/headers';
import { type HeadersArgs, Outlet } from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

/**
 * Pathless login shell for `/login`, `/auth/*`, and `/logout` (PAT-109 / PAT-440).
 */
export function headers({ actionHeaders, loaderHeaders }: HeadersArgs) {
  return {
    ...authPageHeaders,
    ...Object.fromEntries(loaderHeaders),
    ...Object.fromEntries(actionHeaders)
  };
}

export function AuthLayout() {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col items-center justify-center p-6">
      <Outlet />
    </div>
  );
}

export function AuthErrorBoundary() {
  return <GeneralErrorBoundary />;
}

export { AuthErrorBoundary as ErrorBoundary, AuthLayout as default };
