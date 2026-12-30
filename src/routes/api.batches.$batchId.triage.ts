import type { ActionFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
export async function action({ context, params, request }: ActionFunctionArgs) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const body: unknown = await readJsonBody(request);
  return context.batches.triageBatch(params.batchId ?? '', body);
}
