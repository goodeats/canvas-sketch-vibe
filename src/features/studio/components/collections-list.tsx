import { formatCreated } from '@features/rolls/components/roll-time';
import {
  COLLECTION_DESCRIPTION_MAX,
  COLLECTION_KEYWORD_MAX,
  COLLECTION_KEYWORDS_MAX,
  COLLECTION_NAME_MAX,
  COLLECTION_TAG_MAX,
  COLLECTION_TAGS_MAX,
  type CollectionActionResult,
  type CollectionSummary,
  collectionArtworkCount,
  collectionPath
} from '@shared/studio/collections';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function ChipList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-muted-foreground text-xs">{empty}</p>;
  return (
    <ul className="flex min-w-0 list-none flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item}>
          <Badge variant="secondary" className="max-w-full truncate font-normal">
            {item}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function CollectionCard({ collection }: { collection: CollectionSummary }) {
  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={collectionPath(collection.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {collection.name}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {collectionArtworkCount(collection.artworkCount)} · updated {formatCreated(collection.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="collectionId" value={collection.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${collection.name}`}
            onClick={(event) => {
              if (
                !window.confirm(
                  `Delete the “${collection.name}” collection? Its artworks stay in the catalog.`
                )
              ) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Form>
      </div>
      <p className="text-muted-foreground min-w-0 text-sm leading-6 break-words">
        {collection.description || 'No description yet.'}
      </p>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-muted-foreground text-xs font-medium">Tags</p>
        <ChipList items={collection.tags} empty="No tags yet." />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-muted-foreground text-xs font-medium">Keywords</p>
        <ChipList items={collection.keywords} empty="No keywords yet." />
      </div>
    </li>
  );
}

export function CollectionsList({
  collections,
  result
}: {
  collections: CollectionSummary[];
  result?: CollectionActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Collections</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Theme and palette series for your prints. Tags name the look; keywords are the phrases you plan to
          use in a listing. Enter both by hand, separated by commas or new lines.
        </p>
      </header>

      {result ? (
        <p
          role={result.ok ? 'status' : 'alert'}
          className={
            result.ok
              ? 'text-brand text-sm'
              : 'border-destructive/40 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm'
          }
        >
          {result.message}
        </p>
      ) : null}

      <Form
        method="post"
        className="flex min-w-0 flex-col gap-3 rounded-xl border p-4 md:p-5"
        aria-labelledby="new-collection-heading"
      >
        <input type="hidden" name="intent" value="create" />
        <div className="flex flex-col gap-1">
          <h2 id="new-collection-heading" className="text-sm font-medium">
            New collection
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Name the series now. You can assign artworks and edit tags after it exists.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="collection-name">Name</Label>
            <Input
              id="collection-name"
              name="name"
              required
              maxLength={COLLECTION_NAME_MAX}
              placeholder="Nursery palette"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="collection-tags">Tags</Label>
            <Input
              id="collection-tags"
              name="tags"
              maxLength={COLLECTION_TAGS_MAX * (COLLECTION_TAG_MAX + 2)}
              placeholder="nursery, botanical, earth tones"
              className="min-h-11 text-base"
            />
            <p className="text-muted-foreground text-xs">
              Up to {COLLECTION_TAGS_MAX} short labels. Blank is fine.
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="collection-description">Description</Label>
            <Textarea
              id="collection-description"
              name="description"
              rows={2}
              maxLength={COLLECTION_DESCRIPTION_MAX}
              placeholder="What ties these pieces together?"
              className="text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="collection-keywords">Keywords</Label>
            <Input
              id="collection-keywords"
              name="keywords"
              maxLength={COLLECTION_KEYWORDS_MAX * (COLLECTION_KEYWORD_MAX + 2)}
              placeholder="nursery wall art, neutral printable, woodland animal print"
              className="min-h-11 text-base"
            />
            <p className="text-muted-foreground text-xs">
              Up to {COLLECTION_KEYWORDS_MAX} SEO phrases for Etsy or other listings. Blank is fine.
            </p>
          </div>
        </div>
        <div>
          <Button type="submit" className="min-h-11" disabled={busy}>
            <Plus aria-hidden="true" />
            Create collection
          </Button>
        </div>
      </Form>

      {collections.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Layers className="size-4" aria-hidden="true" />
            No collections yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Create one above, then open it to assign rolled artworks. Collections never delete your rolls.
          </p>
        </div>
      ) : (
        <section aria-labelledby="collections-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="collections-heading" className="text-sm font-medium">
            All collections
          </h2>
          <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
            {collections.map((collection) => (
              <CollectionCard key={collection.id} collection={collection} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground text-xs">
        {collections.length} {collections.length === 1 ? 'collection' : 'collections'}, A to Z.
      </p>
    </main>
  );
}
