import type { ActionFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader() {
  return rollHttpResponse({
    kind: 'json',
    status: 405,
    body: { message: 'Use POST to publish or DELETE to unpublish.' },
    allow: 'POST, DELETE'
  });
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const rollId = params.rollId ?? '';
  if (request.method === 'DELETE') return rollHttpResponse(context.shares.revokeJson(rollId));
  if (request.method !== 'POST') {
    return rollHttpResponse({
      kind: 'json',
      status: 405,
      body: { message: 'Use POST to publish or DELETE to unpublish.' },
      allow: 'POST, DELETE'
    });
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return rollHttpResponse(context.shares.publishJson(rollId, body));
}
