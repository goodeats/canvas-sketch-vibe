import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ params, context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.rollFeed.getJson(params.rollId ?? ''));
}
