import { DashboardView } from '@features/studio/dashboard-view';
import type { DashboardMetrics } from '@shared/studio/dashboard-metrics';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const metrics: DashboardMetrics = context.publications.dashboardMetrics();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    metrics
  };
}

export function meta() {
  return pageMeta('Studio');
}

export function DashboardRoute() {
  const { staging, metrics } = useLoaderData<typeof loader>();
  return <DashboardView staging={staging} metrics={metrics} />;
}

export default DashboardRoute;
