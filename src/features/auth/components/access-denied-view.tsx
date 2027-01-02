import { APP_BRAND, ARTIST_NAME } from '@shared/brand';
import { AuthMark } from './auth-mark';

export type AccessDeniedViewProps = {
  /** Product brand shown in the heading. Defaults to trAIngles. */
  brand?: string;
  loginHref?: string;
  /** When true, offer a quiet path back to owner GitHub sign-in. */
  showOwnerSignIn?: boolean;
};

/**
 * Friendly closed-studio page for denied GitHub users and (via LoginView) logged-out visitors.
 * Public destinations only: gallery landings and an explanation of share links. No request-access.
 */
export function AccessDeniedView({
  brand = APP_BRAND,
  loginHref = '/login',
  showOwnerSignIn = true
}: AccessDeniedViewProps) {
  return (
    <main className="bg-card text-card-foreground w-full max-w-sm rounded-2xl p-7 text-center shadow-xl ring-1 ring-foreground/10">
      <AuthMark />
      <h1 className="mt-4 text-lg font-semibold tracking-tight">{brand}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        {brand} is {ARTIST_NAME}&apos;s personal studio. Signed-in tools stay with the owner.
      </p>
      <nav className="mt-6 flex flex-col items-center gap-1" aria-label="Public pages">
        <a
          href="/o"
          className="text-foreground inline-flex min-h-11 items-center justify-center text-base underline-offset-4 hover:underline"
        >
          Browse the gallery
        </a>
        <p className="text-muted-foreground mt-2 text-sm">
          Public share links still open without an account. Use the link you were sent.
        </p>
      </nav>
      {showOwnerSignIn ? (
        <a
          href={loginHref}
          className="text-muted-foreground mt-6 inline-flex min-h-11 items-center justify-center text-base"
        >
          Owner sign-in
        </a>
      ) : null}
    </main>
  );
}
