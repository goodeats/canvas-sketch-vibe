import type { LoaderFunctionArgs } from 'react-router';
export async function loader({ context, params, request }: LoaderFunctionArgs) {
  return context.batches.rolls(params.batchId ?? '', new URL(request.url).searchParams);
}
