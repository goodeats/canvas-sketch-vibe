import type { ActionFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader() {
  return rollHttpResponse({ kind: 'json', status: 405, body: { message: 'Use POST.' }, allow: 'POST' });
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return rollHttpResponse(context.rollFeed.starJson(params.rollId ?? '', body));
}
