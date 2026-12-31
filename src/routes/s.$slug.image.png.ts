import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

/** The rendered PNG bytes for a live share. Revoking the share makes this 404. */
export async function loader({ params, context }: LoaderFunctionArgs) {
  const response = rollHttpResponse(await context.shares.publicPng(params.slug ?? ''));
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
