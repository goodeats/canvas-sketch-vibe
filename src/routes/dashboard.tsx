import { DashboardView } from '@features/studio/dashboard-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Studio · Canvas Sketch Vibe' }];
}

export function DashboardRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DashboardView staging={staging} />;
}

export default DashboardRoute;
