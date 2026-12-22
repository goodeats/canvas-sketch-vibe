import { GithubRedirectView } from '@features/auth/components/github-redirect-view';
import { LoginView } from '@features/auth/components/login-view';
import { APP_NAME } from '@shared/auth/constants';
import { type ActionFunctionArgs, data, type MetaFunction, redirect, useActionData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function meta(): ReturnType<MetaFunction> {
  return [...pageMeta('Redirecting'), { name: 'robots', content: 'noindex' }];
}

/**
 * POST starts GitHub OAuth (PKCE + state). GET /auth/github stays on the Express
 * auth gate (redirect to /login, or forward a misdirected callback) so this
 * action's document response is not wiped by a loader revalidation.
 */
export async function action({ request, context }: ActionFunctionArgs) {
  const auth = context.auth;
  if (!auth) throw redirect('/', 303);
  const form = await request.formData();
  const result = auth.startGithub({ next: form.get('next'), form });
  if (result.kind === 'honeypot') {
    return data(
      {
        kind: 'honeypot' as const,
        next: result.next,
        message: 'Sign-in could not be verified. Try again.',
        appName: APP_NAME
      },
      { status: 403 }
    );
  }
  // 200 + Refresh so Set-Cookie lands before the browser leaves for GitHub.
  // A 303 Location to github.com can drop the in-flight oauthAttemptId cookie.
  return data(
    { kind: 'redirect' as const, authorizeUrl: result.authorizeUrl },
    {
      status: 200,
      headers: { Refresh: `0;url=${result.authorizeUrl}` }
    }
  );
}

export function AuthGithubRoute() {
  const actionData = useActionData<typeof action>();
  if (!actionData) return null;
  if (actionData.kind === 'honeypot') {
    return <LoginView appName={actionData.appName} next={actionData.next} message={actionData.message} />;
  }
  return <GithubRedirectView authorizeUrl={actionData.authorizeUrl} />;
}

export default AuthGithubRoute;
