import { RollsShell } from '@features/rolls/components/rolls-shell';
import { CollectionsList } from '@features/studio/components/collections-list';
import {
  type CollectionActionResult,
  type CollectionSummary,
  collectionPath,
  parseCollectionId
} from '@shared/studio/collections';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useActionData, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const collections: CollectionSummary[] = context.collections.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    collections
  };
}

export async function action({
  request,
  context
}: ActionFunctionArgs): Promise<CollectionActionResult & { href?: string }> {
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'create': {
        const collection = context.collections.create(Object.fromEntries(form));
        return { ok: true, href: collectionPath(collection.id), message: `“${collection.name}” created.` };
      }
      case 'delete': {
        context.collections.delete(parseCollectionId(form.get('collectionId')));
        return { ok: true, message: 'Collection deleted. Its artworks stay in the catalog.' };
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
  return pageMeta('Collections');
}

export function CollectionsIndexRoute() {
  const { staging, collections } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const assigned = collections.reduce((total, collection) => total + collection.artworkCount, 0);
  return (
    <RollsShell
      section="collections"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio collections</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Group rolls into theme and palette series. Tags and keywords are notes for listing SEO, not a
            checkout.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Collections</dt>
            <dd className="text-right font-mono tabular-nums">{collections.length}</dd>
            <dt className="text-muted-foreground">Assignments</dt>
            <dd className="text-right font-mono tabular-nums">{assigned}</dd>
          </dl>
        </section>
      }
    >
      <CollectionsList collections={collections} result={result} />
    </RollsShell>
  );
}

export default CollectionsIndexRoute;
