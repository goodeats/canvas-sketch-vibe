import { type ActionFunctionArgs, data, type LoaderFunctionArgs, redirect } from 'react-router';

function completeStagingTestLogin(
  request: Request,
  context: LoaderFunctionArgs['context'] | ActionFunctionArgs['context']
) {
  const auth = context.auth;
  if (!auth) {
    throw data(null, { status: 404 });
  }

  const url = new URL(request.url);
  const result = auth.completeStagingTestLogin({
    authorizationHeader: request.headers.get('authorization'),
    next: url.searchParams.get('next')
  });

  if (result.kind === 'not_found') {
    throw data(null, { status: 404 });
  }
  if (result.kind === 'unauthorized') {
    throw data({ error: 'Unauthorized' }, { status: 401 });
  }
  throw redirect(result.to, 303);
}

/** Staging-only seeded test login (PAT-440). Bearer STAGING_TEST_LOGIN_TOKEN; 404 when disabled. */
export async function loader({ request, context }: LoaderFunctionArgs) {
  return completeStagingTestLogin(request, context);
}

export async function action({ request, context }: ActionFunctionArgs) {
  return completeStagingTestLogin(request, context);
}

export default function AuthStagingTestLoginRoute() {
  return null;
}
