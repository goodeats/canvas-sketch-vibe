import { AuthMark } from './auth-mark';

export type AccessDeniedViewProps = {
  appName: string;
  loginHref?: string;
};

export function AccessDeniedView({ appName, loginHref = '/login' }: AccessDeniedViewProps) {
  return (
    <main className="bg-card text-card-foreground w-full max-w-sm rounded-2xl p-7 text-center shadow-xl ring-1 ring-foreground/10">
      <AuthMark />
      <h1 className="mt-4 text-lg font-semibold tracking-tight">Access denied</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        This GitHub account isn&apos;t allowed to use {appName}. No account was created.
      </p>
      <a
        href={loginHref}
        className="text-muted-foreground mt-6 inline-flex min-h-11 items-center justify-center text-base"
      >
        Back to sign in
      </a>
    </main>
  );
}
