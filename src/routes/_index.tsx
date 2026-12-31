import { HomeDashboard } from '@features/home/home-dashboard';
import { ROLLS_PATH, type RollFeedPage } from '@shared/rolls/feed';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(ROLLS_PATH, request.url);
  url.searchParams.set('limit', '6');
  const { rolls }: RollFeedPage = context.rollFeed.list(url);
  return {
    staging: url.hostname === 'staging.traingles.com',
    recent: rolls.map(({ id, recipe, seed }) => ({ id, recipe, seed, src: `/api/rolls/${id}.png` }))
  };
}

export function meta() {
  return pageMeta('Home');
}

export default function IndexRoute() {
  return <HomeDashboard {...useLoaderData<typeof loader>()} />;
}
