import { HONEYPOT_FIELD } from '@shared/auth/constants';
import { Button } from '@/components/ui/button';
import { AuthMark, GitHubMark } from './auth-mark';

export type LoginViewProps = {
  appName: string;
  next: string;
  message?: string;
  locked?: boolean;
};

export function LoginView({ appName, next, message, locked = false }: LoginViewProps) {
  return (
    <main className="bg-card text-card-foreground w-full max-w-sm rounded-2xl p-7 text-center shadow-xl ring-1 ring-foreground/10">
      <AuthMark />
      <h1 className="mt-4 text-lg font-semibold tracking-tight">{appName}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Owner sign-in only. Use the GitHub account that owns this app.
      </p>
      <form method="post" action="/auth/github" className="relative mt-6">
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
