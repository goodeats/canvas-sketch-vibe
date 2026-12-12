import { RollFeed } from '@features/rolls/components/roll-feed';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData, useOutletContext } from 'react-router';
import { LibraryLayout } from '@/components/layout/library-layout';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Starred rolls');
}

export function loader({ request, context }: LoaderFunctionArgs) {
  return context.rollFeed.list(new URL(request.url));
}

export function StarredRollsRoute() {
  const page = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  return (
    <LibraryLayout section="feed" starred staging={staging}>
      <RollFeed page={page} />
    </LibraryLayout>
  );
}

export default StarredRollsRoute;
