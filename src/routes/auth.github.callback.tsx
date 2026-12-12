import { AccessDeniedView } from '@features/auth/components/access-denied-view';
import { LoginView } from '@features/auth/components/login-view';
import { APP_NAME } from '@shared/auth/constants';
import { data, type LoaderFunctionArgs, type MetaFunction, redirect, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function meta({ data: loaded }: { data?: { kind?: string } }): ReturnType<MetaFunction> {
  const title = loaded?.kind === 'denied' ? 'Access denied' : 'Sign in';
  return [...pageMeta(title), { name: 'robots', content: 'noindex' }];
}

export async function loader({ request, context }: LoaderFunctionArgs) {
  const auth = context.auth;
  if (!auth) throw redirect('/', 303);
  const url = new URL(request.url);
  const result = await auth.completeGithub(url.searchParams);
  if (result.kind === 'redirect') throw redirect(result.to, 303);
  if (result.kind === 'denied') {
    return data({ kind: 'denied' as const, appName: APP_NAME }, { status: 403 });
  }
  return data(
    {
      kind: 'error' as const,
      appName: APP_NAME,
      next: '/',
      message: result.message
    },
    { status: result.status }
  );
}

export function AuthGithubCallbackRoute() {
  const loaded = useLoaderData<typeof loader>();
  if (loaded.kind === 'denied') {
    return <AccessDeniedView appName={loaded.appName} />;
  }
  return <LoginView appName={loaded.appName} next={loaded.next} message={loaded.message} />;
}

export default AuthGithubCallbackRoute;
