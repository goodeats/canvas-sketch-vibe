import { RollFeed } from '@features/rolls/components/roll-feed';
import { RollsShell } from '@features/rolls/components/rolls-shell';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData, useOutletContext } from 'react-router';

export function loader({ request, context }: LoaderFunctionArgs) {
  return context.rollFeed.list(new URL(request.url));
}

export function RollsIndex() {
  const page = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  return (
    <RollsShell
      section="feed"
      view={page.filters.view}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Details</h2>
          <p className="text-muted-foreground text-sm">
            Open a roll to see its metadata. Threads and lab controls will plug in here.
          </p>
        </section>
      }
    >
      <RollFeed page={page} />
    </RollsShell>
  );
}

export default RollsIndex;
