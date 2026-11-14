import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ request, params, context }: LoaderFunctionArgs) {
  const width = new URL(request.url).searchParams.get('width');
  return rollHttpResponse(context.rollFeed.png(params.rollId ?? '', width));
}
