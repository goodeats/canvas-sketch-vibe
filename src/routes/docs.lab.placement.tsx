import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Placement · Canvas Sketch Vibe' }];
}

export function DocsLabPlacementRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="labPlacement" staging={staging} />;
}

export default DocsLabPlacementRoute;
