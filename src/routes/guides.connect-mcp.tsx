import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Connect MCP · Canvas Sketch Vibe' }];
}

export function GuidesConnectMcpRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="guideConnectMcp" staging={staging} />;
}

export default GuidesConnectMcpRoute;
