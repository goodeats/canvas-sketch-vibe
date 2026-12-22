import { LabEditor } from '@features/lab/lab-editor';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Lab');
}

export function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return {
    staging: url.hostname === 'staging.traingles.com',
    ...context.rollFeed.openLab(url)
  };
}

export function LabRoute() {
  const data = useLoaderData<typeof loader>();
  return <LabEditor open={data} staging={data.staging} />;
}

export default LabRoute;
