import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

/** Featured roll PNG for a public (or owner-preview) landing. Unknown/unpublished slugs 404. */
export async function loader({ request, params, context }: LoaderFunctionArgs) {
  const signedIn = Boolean(context.currentUser ?? context.auth?.isSignedIn());
  const query = new URL(request.url).searchParams;
  return rollHttpResponse(
    await context.landings.publicPng(params.slug ?? '', {
      signedIn,
      artwork: query.get('artwork'),
      social: query.get('social') === '1'
    })
  );
}
