import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return pageMeta('Engine pins');
}

export function DocsLabEnginesRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="labEngines" staging={staging} />;
}

export default DocsLabEnginesRoute;
