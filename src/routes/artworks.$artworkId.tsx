import { RollsShell } from '@features/rolls/components/rolls-shell';
import { ArtworkDetailView } from '@features/studio/components/artwork-detail-view';
import type { ArtworkActionResult } from '@shared/studio/artworks';
import { ARTWORKS_PATH } from '@shared/studio/artworks';
import { type CollectionSummary, parseCollectionId } from '@shared/studio/collections';
import { type OfferSummary, parseOfferId } from '@shared/studio/offers';
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  useActionData,
  useLoaderData
} from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const artworkId = params.artworkId;
  const artwork = artworkId ? context.artworks.find(artworkId) : null;
  if (!artwork) throw data({ message: 'That artwork is not in the catalog.' }, { status: 404 });
  const collections: CollectionSummary[] = context.collections.list();
  const offers: OfferSummary[] = context.offers.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    artwork,
    collections,
    offers
  };
}

export async function action({ request, params, context }: ActionFunctionArgs): Promise<ArtworkActionResult> {
  const rollId = params.artworkId;
  if (!rollId) throw data({ message: 'That artwork is not in the catalog.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'save-notes':
        context.artworks.saveCurationNotes(rollId, form.get('curationNotes'));
        return { ok: true, message: 'Curation notes saved.' };
      case 'add-variant':
        context.artworks.addVariant(rollId, Object.fromEntries(form));
        return { ok: true, message: 'File variant added.' };
      case 'delete-variant': {
        const variantId = form.get('variantId');
        if (typeof variantId !== 'string' || variantId === '') {
          throw new Error('Choose a variant to delete.');
        }
        context.artworks.deleteVariant(rollId, variantId);
        return { ok: true, message: 'File variant deleted. The roll is unchanged.' };
      }
      case 'add-to-collection': {
        const collection = context.collections.addArtwork(
          parseCollectionId(form.get('collectionId')),
          rollId
        );
        return { ok: true, message: `Added to “${collection.name}”.` };
      }
      case 'remove-from-collection': {
        const collection = context.collections.removeArtwork(
          parseCollectionId(form.get('collectionId')),
          rollId
        );
        return { ok: true, message: `Removed from “${collection.name}”. The roll stays.` };
      }
      case 'add-to-offer': {
        const offer = context.offers.addArtwork(parseOfferId(form.get('offerId')), rollId);
        return { ok: true, message: `Added to “${offer.name}”.` };
      }
      case 'remove-from-offer': {
        const offer = context.offers.removeArtwork(parseOfferId(form.get('offerId')), rollId);
        return { ok: true, message: `Removed from “${offer.name}”. The roll stays.` };
      }
      default:
        return { ok: false, message: 'Unknown action.' };
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error && error.message ? error.message : 'Could not save that change.'
    };
  }
}

export const meta: MetaFunction<typeof loader> = ({ data }) => pageMeta(data?.artwork.recipe ?? 'Artwork');

export function ArtworkDetailRoute() {
  const { staging, artwork, collections, offers } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <RollsShell
      section="artworks"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Sell-side view</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Provenance stays on the roll. Add curation notes, file variants, and collection or offer
            assignments here. Linked posting log entries show up once you add them.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            {artwork.variants.length} {artwork.variants.length === 1 ? 'file variant' : 'file variants'} ·{' '}
            {artwork.collections.length} {artwork.collections.length === 1 ? 'collection' : 'collections'} ·{' '}
            {artwork.offers.length} {artwork.offers.length === 1 ? 'offer' : 'offers'} ·{' '}
            {artwork.curationNotes.trim() ? 'notes saved' : 'no notes yet'}
          </p>
        </section>
      }
    >
      <ArtworkDetailView artwork={artwork} collections={collections} offers={offers} result={result} />
    </RollsShell>
  );
}

export function ArtworkDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That artwork is not in the catalog."
            body="It may have been removed, or the link is wrong."
            backHref={ARTWORKS_PATH}
            backLabel="Back to Artworks"
          />
        )
      }}
    />
  );
}

export { ArtworkDetailErrorBoundary as ErrorBoundary };
export default ArtworkDetailRoute;
