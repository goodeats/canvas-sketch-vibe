import { RollFeed } from '@features/rolls/components/roll-feed';
import { starredFeedRedirect } from '@shared/rolls/feed';
import type { LoaderFunctionArgs } from 'react-router';
import { redirect, useLoaderData, useOutletContext } from 'react-router';
import { LibraryLayout } from '@/components/layout/library-layout';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Rolls');
}

export function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const legacyStarred = starredFeedRedirect(url);
  if (legacyStarred) return redirect(legacyStarred);
  return context.rollFeed.list(url);
}

export function RollsIndex() {
  const page = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  return (
    <LibraryLayout section="feed" staging={staging}>
      <RollFeed page={page} />
    </LibraryLayout>
  );
}

export default RollsIndex;
