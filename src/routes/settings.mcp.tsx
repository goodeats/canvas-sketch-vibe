import { RollsShell } from '@features/rolls/components/rolls-shell';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { AccessControls } from '@/components/mcp-access';
import { pageMeta } from '@/lib/page-meta';

export const meta = () => pageMeta('MCP access');
export function loader({ context, request }: LoaderFunctionArgs) {
  if (!context.currentUser) throw new Response(null, { status: 403 });
  const url = new URL('/mcp', request.url);
  return {
    url: url.href,
    staging: url.hostname === 'staging.traingles.com',
    enabled: Boolean(process.env.MCP_BEARER_TOKEN)
  };
}

export default function McpSettings() {
  const data = useLoaderData<typeof loader>();
  return (
    <RollsShell section="mcp" staging={data.staging} starred={false}>
      <AccessControls {...data} />
    </RollsShell>
  );
}
