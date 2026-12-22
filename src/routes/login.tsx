import { LoginView } from '@features/auth/components/login-view';
import { APP_NAME } from '@shared/auth/constants';
import { type LoaderFunctionArgs, type MetaFunction, redirect, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function meta(): ReturnType<MetaFunction> {
  return [...pageMeta('Sign in'), { name: 'robots', content: 'noindex' }];
}

export function loader({ request, context }: LoaderFunctionArgs) {
  const auth = context.auth;
  const url = new URL(request.url);
  const next = auth?.safeNext(url.searchParams.get('next')) ?? '/';
  if (!auth) {
    throw redirect(next, 303);
  }
  if (auth.isSignedIn()) {
    throw redirect(next, 303);
  }
  const locked = url.searchParams.get('locked') === '1';
  const message = locked
    ? 'Too many sign-in attempts. Try again later.'
    : (url.searchParams.get('message') ?? undefined);
  return { next, message, locked, appName: APP_NAME };
}

export function LoginRoute() {
  const data = useLoaderData<typeof loader>();
  return <LoginView {...data} />;
}

export default LoginRoute;
