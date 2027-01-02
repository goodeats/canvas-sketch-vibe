import { RollsShell } from '@features/rolls/components/rolls-shell';
import { PostingLogEntryView } from '@features/studio/components/posting-log-entry-view';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { OfferSummary } from '@shared/studio/offers';
import {
  PUBLICATIONS_PATH,
  type PublicationActionResult,
  type PublicationDetail
} from '@shared/studio/publications';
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
  const publicationId = params.publicationId;
  const publication: PublicationDetail | null = publicationId
    ? context.publications.find(publicationId)
    : null;
  if (!publication) throw data({ message: 'That posting log entry does not exist.' }, { status: 404 });
  const offers: OfferSummary[] = context.offers.list();
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    publication,
    offers,
    artworks
  };
}

export async function action({
  request,
  params,
  context
}: ActionFunctionArgs): Promise<PublicationActionResult | Response> {
  const publicationId = params.publicationId;
  if (!publicationId) throw data({ message: 'That posting log entry does not exist.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'save': {
        const publication = context.publications.update(publicationId, Object.fromEntries(form));
        return { ok: true, message: `“${publication.channel}” saved.` };
      }
      case 'delete':
        context.publications.delete(publicationId);
        return redirect(PUBLICATIONS_PATH);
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
  pageMeta(loaderData?.publication.channel ?? 'Posting log entry');

export function PostingLogEntryRoute() {
  const { staging, publication, offers, artworks } = useLoaderData<typeof loader>();
  const result = useActionData<PublicationActionResult>();
  return (
    <RollsShell
      section="posting-log"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Entry details</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Track visits, favorites, orders, and clicks yourself. A promo keeps a referral tag and the offer
            it points at.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            {publication.type} · {publication.status}
            {publication.subjectLabel ? ` · ${publication.subjectLabel}` : ''}
          </p>
        </section>
      }
    >
      <PostingLogEntryView publication={publication} offers={offers} artworks={artworks} result={result} />
    </RollsShell>
  );
}

export function PostingLogEntryErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That posting log entry does not exist."
            body="It may have been deleted, or the link is wrong."
            backHref={PUBLICATIONS_PATH}
            backLabel="Back to Posting log"
          />
        )
      }}
    />
  );
}

export { PostingLogEntryErrorBoundary as ErrorBoundary };
export default PostingLogEntryRoute;
