import { RollsShell } from '@features/rolls/components/rolls-shell';
import { SharesList } from '@features/rolls/components/shares-list';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: url.hostname === 'staging.traingles.com',
    origin: url.origin,
    rolls: artworks.map(({ id, recipe, seed }) => ({ id, recipe, seed })),
    shares: context.shares.list()
  };
}

export const meta: MetaFunction = () => pageMeta('Shared');

export function SharesRoute() {
  const { staging, origin, rolls, shares } = useLoaderData<typeof loader>();
  return (
    <RollsShell
      section="shares"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Who can view a link</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Anyone who has the link can see the image, without signing in. The seed and recipe stay hidden
            unless you include them for that roll.
          </p>
        </section>
      }
    >
      <SharesList initialShares={shares} rolls={rolls} origin={origin} />
    </RollsShell>
  );
}

export default SharesRoute;
