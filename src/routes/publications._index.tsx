import { RollsShell } from '@features/rolls/components/rolls-shell';
import { PublicationsList } from '@features/studio/components/publications-list';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { OfferSummary } from '@shared/studio/offers';
import {
  type PublicationActionResult,
  type PublicationSummary,
  parsePublicationId,
  publicationPath
} from '@shared/studio/publications';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useActionData, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const publications: PublicationSummary[] = context.publications.list();
  const offers: OfferSummary[] = context.offers.list();
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    publications,
    offers,
    artworks
  };
}

export async function action({
  request,
  context
}: ActionFunctionArgs): Promise<PublicationActionResult & { href?: string }> {
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'create': {
        const publication = context.publications.create(Object.fromEntries(form));
        return {
          ok: true,
          href: publicationPath(publication.id),
          message: `“${publication.channel}” publication created.`
        };
      }
      case 'delete': {
        context.publications.delete(parsePublicationId(form.get('publicationId')));
        return { ok: true, message: 'Publication deleted. The linked offer or artwork stays.' };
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
  return pageMeta('Publications');
}

export function PublicationsIndexRoute() {
  const { staging, publications, offers, artworks } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const live = publications.filter((publication) => publication.status === 'live').length;
  return (
    <RollsShell
      section="publications"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio publications</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Gumroad, Etsy, X, and print-shop listings tracked by hand. Fees and net are typed in — nothing is
            charged or synced here.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Publications</dt>
            <dd className="text-right font-mono tabular-nums">{publications.length}</dd>
            <dt className="text-muted-foreground">Live</dt>
            <dd className="text-right font-mono tabular-nums">{live}</dd>
          </dl>
        </section>
      }
    >
      <PublicationsList publications={publications} offers={offers} artworks={artworks} result={result} />
    </RollsShell>
  );
}

export default PublicationsIndexRoute;
