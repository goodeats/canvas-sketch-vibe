import type { LoaderFunctionArgs } from 'react-router';
export async function loader({ context, request }: LoaderFunctionArgs) {
  return context.batches.list(new URL(request.url).searchParams);
}

export async function action({ context, request }: import('react-router').ActionFunctionArgs) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  return context.batches.create(await request.json().catch(() => null), request.signal);
}
