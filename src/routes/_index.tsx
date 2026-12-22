import { type HomeCounts, HomeDashboard } from '@features/home/home-dashboard';
import { ROLL_FEED_MAX_LIMIT, STARRED_ROLLS_PATH } from '@shared/rolls/feed';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const starredUrl = new URL(STARRED_ROLLS_PATH, request.url);
  starredUrl.searchParams.set('limit', String(ROLL_FEED_MAX_LIMIT));
  const starredPage = context.rollFeed.list(starredUrl);
  // Every stored roll is an artwork in the studio catalog — same full list length.
  const artworkCount = context.artworks.list().length;
  const counts: HomeCounts = {
    rolls: artworkCount,
    artworks: artworkCount,
    starred: starredPage.rolls.length,
    shares: context.shares.list().length,
    savedDesigns: context.savedDesigns.list().length,
    collections: context.collections.list().length,
    offers: context.offers.list().length,
    publications: context.publications.list().length,
    campaigns: context.campaigns.list().length
  };
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    counts
  };
}

export function meta() {
  return pageMeta('Home');
}

export function IndexRoute() {
  const { staging, counts } = useLoaderData<typeof loader>();
  return <HomeDashboard staging={staging} counts={counts} />;
}

export default IndexRoute;
