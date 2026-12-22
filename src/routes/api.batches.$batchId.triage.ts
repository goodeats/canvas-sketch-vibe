import type { ActionFunctionArgs } from 'react-router';
export async function action({ context, params, request }: ActionFunctionArgs) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const body: unknown = await request.json().catch(() => null);
  return context.batches.triageBatch(params.batchId ?? '', body);
}
