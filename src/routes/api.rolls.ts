import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ request, context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.rollFeed.listJson(new URL(request.url)));
}

export async function action({ request, context }: ActionFunctionArgs) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return rollHttpResponse(context.rollFeed.createJson(body));
}
