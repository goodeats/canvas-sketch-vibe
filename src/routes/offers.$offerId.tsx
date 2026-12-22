import { RollsShell } from '@features/rolls/components/rolls-shell';
import { OfferDetailView } from '@features/studio/components/offer-detail-view';
import type { ArtworkSummary } from '@shared/studio/artworks';
import {
  OFFERS_PATH,
  type OfferActionResult,
  type OfferDetail,
  parseOfferRollId
} from '@shared/studio/offers';
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData
} from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const offerId = params.offerId;
  const offer: OfferDetail | null = offerId ? context.offers.find(offerId) : null;
  if (!offer) throw data({ message: 'That offer does not exist.' }, { status: 404 });
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    offer,
    artworks
  };
}

export async function action({
  request,
  params,
  context
}: ActionFunctionArgs): Promise<OfferActionResult | Response> {
  const offerId = params.offerId;
  if (!offerId) throw data({ message: 'That offer does not exist.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'save': {
        const offer = context.offers.update(offerId, Object.fromEntries(form));
        return { ok: true, message: `“${offer.name}” saved.` };
      }
      case 'delete':
        context.offers.delete(offerId);
        return redirect(OFFERS_PATH);
      case 'add-artwork': {
        const offer = context.offers.addArtwork(offerId, parseOfferRollId(form.get('rollId')));
        return { ok: true, message: `Artwork added to “${offer.name}”.` };
      }
      case 'remove-artwork': {
        const offer = context.offers.removeArtwork(offerId, parseOfferRollId(form.get('rollId')));
        return {
          ok: true,
          message: `Artwork removed from “${offer.name}”. The roll stays.`
        };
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

export const meta: MetaFunction<typeof loader> = ({ data: loaderData }) =>
  pageMeta(loaderData?.offer.name ?? 'Offer');

export function OfferDetailRoute() {
  const { staging, offer, artworks } = useLoaderData<typeof loader>();
  const result = useActionData<OfferActionResult>();
  return (
    <RollsShell
      section="offers"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Offer details</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Assign any roll. The join is many-to-many, so one artwork can sit in several offers without being
            copied. An offer always keeps at least one artwork.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            {offer.artworkCount} {offer.artworkCount === 1 ? 'artwork' : 'artworks'} · {offer.format} ·{' '}
            {offer.license}
            {offer.sizeSet.length > 0 ? ` · ${offer.sizeSet.length} sizes` : ''}
          </p>
        </section>
      }
    >
      <OfferDetailView offer={offer} artworks={artworks} result={result} />
    </RollsShell>
  );
}

export function OfferDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That offer does not exist."
            body="It may have been deleted, or the link is wrong."
            backHref={OFFERS_PATH}
            backLabel="Back to Offers"
          />
        )
      }}
    />
  );
}

export { OfferDetailErrorBoundary as ErrorBoundary };
export default OfferDetailRoute;
