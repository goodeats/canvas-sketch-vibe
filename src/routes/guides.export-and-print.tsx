import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Export and print · Canvas Sketch Vibe' }];
}

export function GuidesExportAndPrintRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="guideExportAndPrint" staging={staging} />;
}

export default GuidesExportAndPrintRoute;
