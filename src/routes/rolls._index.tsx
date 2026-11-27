import { RollFeed } from '@features/rolls/components/roll-feed';
import { RollsShell } from '@features/rolls/components/rolls-shell';
import { starredFeedRedirect } from '@shared/rolls/feed';
import type { LoaderFunctionArgs } from 'react-router';
import { redirect, useLoaderData, useOutletContext } from 'react-router';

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
    <RollsShell
      section="feed"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Details</h2>
          <p className="text-muted-foreground text-sm">Open a roll to see its recipe, seed, and thread.</p>
        </section>
      }
    >
      <RollFeed page={page} />
    </RollsShell>
  );
}

export default RollsIndex;
