import { RollFeed } from '@features/rolls/components/roll-feed';
import { RollsShell } from '@features/rolls/components/rolls-shell';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData, useOutletContext } from 'react-router';

export function loader({ request, context }: LoaderFunctionArgs) {
  return context.rollFeed.list(new URL(request.url));
}

export function StarredRollsRoute() {
  const page = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  return (
    <RollsShell section="feed" starred staging={staging}>
      <RollFeed page={page} />
    </RollsShell>
  );
}

export default StarredRollsRoute;
