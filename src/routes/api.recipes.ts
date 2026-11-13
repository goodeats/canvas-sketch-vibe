import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.rollFeed.recipesJson());
}
