import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ request, context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.rollFeed.listJson(new URL(request.url)));
}
