import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return pageMeta('Lab');
}

export function DocsLabRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="lab" staging={staging} />;
}

export default DocsLabRoute;
