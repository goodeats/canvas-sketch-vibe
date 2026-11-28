import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Lab · Canvas Sketch Vibe' }];
}

export function DocsLabRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="lab" staging={staging} />;
}

export default DocsLabRoute;
