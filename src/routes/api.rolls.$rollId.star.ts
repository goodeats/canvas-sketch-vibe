import type { ActionFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { rollHttpResponse } from './roll-http.server';

export function loader() {
  return rollHttpResponse({ kind: 'json', status: 405, body: { message: 'Use POST.' }, allow: 'POST' });
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const body = await readJsonBody(request);
  return rollHttpResponse(context.rollFeed.starJson(params.rollId ?? '', body));
}
