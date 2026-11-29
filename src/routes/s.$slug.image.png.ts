import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

/** The stored PNG bytes for a live share. Revoking the share makes this 404. */
export function loader({ params, context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.shares.publicPng(params.slug ?? ''));
}
