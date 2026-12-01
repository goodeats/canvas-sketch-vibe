import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AuthMark } from './auth-mark';

export type GithubRedirectViewProps = {
  authorizeUrl: string;
};

export function GithubRedirectView({ authorizeUrl }: GithubRedirectViewProps) {
  return (
    <>
      {/* Fallback when the Refresh response header is stripped; browsers honor this in-body. */}
      <meta httpEquiv="refresh" content={`0;url=${authorizeUrl}`} />
      <main className="bg-card text-card-foreground w-full max-w-sm rounded-2xl p-7 text-center shadow-xl ring-1 ring-foreground/10">
        <AuthMark />
        <h1 className="mt-4 text-lg font-semibold tracking-tight">Continue in GitHub</h1>
        <p className="text-muted-foreground mt-1 text-sm">Redirecting you to GitHub to sign in.</p>
        <a href={authorizeUrl} className={cn(buttonVariants({ size: 'lg' }), 'mt-6 w-full min-h-11')}>
          Continue to GitHub
        </a>
      </main>
    </>
  );
}
