import { RollsShell } from '@features/rolls/components/rolls-shell';
import type { RollView } from '@shared/rolls/feed';
import { type LoaderFunctionArgs, Outlet, useLoaderData, useLocation } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  const host = new URL(request.url).hostname;
  return { staging: host === 'staging.traingles.com' };
}

export function RollsLayout() {
  const { staging } = useLoaderData<typeof loader>();
  const location = useLocation();
  const view: RollView =
    new URLSearchParams(location.search).get('view') === 'starred' ? 'starred' : 'recent';
  const section = location.pathname === '/rolls' ? 'feed' : 'detail';
  return (
    <RollsShell section={section} view={view} staging={staging}>
      <Outlet />
    </RollsShell>
  );
}

export default RollsLayout;
