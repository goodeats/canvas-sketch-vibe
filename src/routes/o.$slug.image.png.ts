import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

/** Featured roll PNG for a public (or owner-preview) landing. Unknown/unpublished slugs 404. */
export function loader({ params, context }: LoaderFunctionArgs) {
  const signedIn = Boolean(context.currentUser ?? context.auth?.isSignedIn());
  return rollHttpResponse(context.landings.publicPng(params.slug ?? '', { signedIn }));
}
