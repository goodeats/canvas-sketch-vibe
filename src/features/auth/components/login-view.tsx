import { HONEYPOT_FIELD } from '@shared/auth/constants';
import { APP_BRAND, ARTIST_NAME } from '@shared/brand';
import { Button } from '@/components/ui/button';
import { AuthMark, GitHubMark } from './auth-mark';

export type LoginViewProps = {
  appName?: string;
  next: string;
  message?: string;
  locked?: boolean;
};

/**
 * Logged-out entry: personal-studio framing with public gallery links, then owner GitHub sign-in.
 * No request-access path (PAT-439).
 */
export function LoginView({ appName = APP_BRAND, next, message, locked = false }: LoginViewProps) {
  return (
    <main className="bg-card text-card-foreground w-full max-w-sm rounded-2xl p-7 text-center shadow-xl ring-1 ring-foreground/10">
      <AuthMark />
      <h1 className="mt-4 text-lg font-semibold tracking-tight">{appName}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        {appName} is {ARTIST_NAME}&apos;s personal studio. Signed-in tools stay with the owner.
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
      <form method="post" action="/auth/github" className="relative mt-8 border-t border-foreground/10 pt-6">
        <input type="hidden" name="next" value={next} />
        <div
          className="absolute -m-px h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap"
          aria-hidden="true"
        >
          <label>
            Company website
            <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <p className="text-muted-foreground text-sm">
          Owner sign-in with the GitHub account that owns this app.
        </p>
        <div
          className={`mt-4 min-h-5 text-xs ${message && !locked ? 'text-destructive' : 'text-muted-foreground'}`}
          role="status"
        >
          {message ?? ''}
        </div>
        <Button type="submit" size="lg" className="mt-4 w-full min-h-11" disabled={locked}>
          <GitHubMark />
          Sign in with GitHub
        </Button>
      </form>
    </main>
  );
}
