import { RollsShell } from '@features/rolls/components/rolls-shell';
import { CollectionDetailView } from '@features/studio/components/collection-detail-view';
import type { ArtworkSummary } from '@shared/studio/artworks';
import {
  COLLECTIONS_PATH,
  type CollectionActionResult,
  type CollectionDetail,
  parseCollectionRollId
} from '@shared/studio/collections';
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
  const collectionId = params.collectionId;
  const collection: CollectionDetail | null = collectionId ? context.collections.find(collectionId) : null;
  if (!collection) throw data({ message: 'That collection does not exist.' }, { status: 404 });
  const artworks: ArtworkSummary[] = context.artworks.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    collection,
    artworks
  };
}

export async function action({
  request,
  params,
  context
}: ActionFunctionArgs): Promise<CollectionActionResult | Response> {
  const collectionId = params.collectionId;
  if (!collectionId) throw data({ message: 'That collection does not exist.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'save': {
        const collection = context.collections.update(collectionId, Object.fromEntries(form));
        return { ok: true, message: `“${collection.name}” saved.` };
      }
      case 'delete':
        context.collections.delete(collectionId);
        return redirect(COLLECTIONS_PATH);
      case 'add-artwork': {
        const collection = context.collections.addArtwork(
          collectionId,
          parseCollectionRollId(form.get('rollId'))
        );
        return { ok: true, message: `Artwork added to “${collection.name}”.` };
      }
      case 'remove-artwork': {
        const collection = context.collections.removeArtwork(
          collectionId,
          parseCollectionRollId(form.get('rollId'))
        );
        return {
          ok: true,
          message: `Artwork removed from “${collection.name}”. The roll stays.`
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
  pageMeta(loaderData?.collection.name ?? 'Collection');

export function CollectionDetailRoute() {
  const { staging, collection, artworks } = useLoaderData<typeof loader>();
  const result = useActionData<CollectionActionResult>();
  return (
    <RollsShell
      section="collections"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Collection details</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Assign any roll. The join is many-to-many, so one artwork can sit in several collections without
            being copied.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            {collection.artworkCount} {collection.artworkCount === 1 ? 'artwork' : 'artworks'} ·{' '}
            {collection.tags.length} {collection.tags.length === 1 ? 'tag' : 'tags'} ·{' '}
            {collection.keywords.length} {collection.keywords.length === 1 ? 'keyword' : 'keywords'}
          </p>
        </section>
      }
    >
      <CollectionDetailView collection={collection} artworks={artworks} result={result} />
    </RollsShell>
  );
}

export function CollectionDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That collection does not exist."
            body="It may have been deleted, or the link is wrong."
            backHref={COLLECTIONS_PATH}
            backLabel="Back to Collections"
          />
        )
      }}
    />
  );
}

export { CollectionDetailErrorBoundary as ErrorBoundary };
export default CollectionDetailRoute;
