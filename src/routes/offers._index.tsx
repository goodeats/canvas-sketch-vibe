import { RollsShell } from '@features/rolls/components/rolls-shell';
import { OffersList } from '@features/studio/components/offers-list';
import type { ArtworkSummary } from '@shared/studio/artworks';
import { type OfferActionResult, type OfferSummary, offerPath, parseOfferId } from '@shared/studio/offers';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useActionData, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const offers: OfferSummary[] = context.offers.list();
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    offers,
    artworks
  };
}

export async function action({
  request,
  context
}: ActionFunctionArgs): Promise<OfferActionResult & { href?: string }> {
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'create': {
        const offer = context.offers.create(Object.fromEntries(form));
        return { ok: true, href: offerPath(offer.id), message: `“${offer.name}” created.` };
      }
      case 'delete': {
        context.offers.delete(parseOfferId(form.get('offerId')));
        return { ok: true, message: 'Offer deleted. Its artworks stay in the catalog.' };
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

export function meta() {
  return pageMeta('Offers');
}

export function OffersIndexRoute() {
  const { staging, offers, artworks } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const assigned = offers.reduce((total, offer) => total + offer.artworkCount, 0);
  return (
    <RollsShell
      section="offers"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio offers</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Packs for print-at-home or digital downloads. Price is a note you type in, not a checkout.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Offers</dt>
            <dd className="text-right font-mono tabular-nums">{offers.length}</dd>
            <dt className="text-muted-foreground">Assignments</dt>
            <dd className="text-right font-mono tabular-nums">{assigned}</dd>
          </dl>
        </section>
      }
    >
      <OffersList offers={offers} artworks={artworks} result={result} />
    </RollsShell>
  );
}

export default OffersIndexRoute;
