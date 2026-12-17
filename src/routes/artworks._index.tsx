import { RollsShell } from '@features/rolls/components/rolls-shell';
import { ArtworksList } from '@features/studio/components/artworks-list';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    artworks
  };
}

export function meta() {
  return pageMeta('Artworks');
}

export function ArtworksIndexRoute() {
  const { staging, artworks } = useLoaderData<typeof loader>();
  const withVariants = artworks.filter((artwork) => artwork.variants.length > 0).length;
  const withNotes = artworks.filter((artwork) => artwork.curationNotes.trim() !== '').length;
  return (
    <RollsShell
      section="artworks"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio catalog</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Every roll is an artwork here. The creative feed stays at Rolls; this view is for selling.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Artworks</dt>
            <dd className="text-right font-mono tabular-nums">{artworks.length}</dd>
            <dt className="text-muted-foreground">With notes</dt>
            <dd className="text-right font-mono tabular-nums">{withNotes}</dd>
            <dt className="text-muted-foreground">With variants</dt>
            <dd className="text-right font-mono tabular-nums">{withVariants}</dd>
          </dl>
        </section>
      }
    >
      <ArtworksList artworks={artworks} />
    </RollsShell>
  );
}

export default ArtworksIndexRoute;
