import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Your first image · Canvas Sketch Vibe' }];
}

export function GuidesFirstImageRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="guideFirstImage" staging={staging} />;
}

export default GuidesFirstImageRoute;
