import type { LoaderFunctionArgs } from 'react-router';
export async function loader({ context, request }: LoaderFunctionArgs) {
  return context.batches.list(new URL(request.url).searchParams);
}
