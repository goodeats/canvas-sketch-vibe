import { formatCreated } from '@features/rolls/components/roll-time';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
import { type ArtworkSummary, artworkPath } from '@shared/studio/artworks';
import {
  COLLECTION_DESCRIPTION_MAX,
  COLLECTION_KEYWORDS_MAX,
  COLLECTION_NAME_MAX,
  COLLECTION_TAGS_MAX,
  COLLECTIONS_PATH,
  type CollectionActionResult,
  type CollectionDetail,
  collectionArtworkCount,
  collectionListText
} from '@shared/studio/collections';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function AssignedArtwork({
  collection,
  artwork,
  onExpand
}: {
  collection: CollectionDetail;
  artwork: CollectionDetail['artworks'][number];
  onExpand: (id: string) => void;
}) {
  return (
    <li className="bg-card flex min-w-0 items-start justify-between gap-2 rounded-lg border p-2.5">
      <Link
        to={artworkPath(artwork.id)}
        className="flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <img
          src={`/api/rolls/${artwork.id}.png`}
          alt=""
          className="size-14 shrink-0 rounded object-cover ring-1 ring-foreground/10"
          loading="lazy"
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-medium">{artwork.recipe}</span>
          <span className="text-muted-foreground truncate font-mono text-xs">
            {artwork.seed} · rev {artwork.revision}
          </span>
        </span>
      </Link>
      <RollViewerButton roll={artwork} onOpen={onExpand} />
      <Form method="post">
        <input type="hidden" name="intent" value="remove-artwork" />
        <input type="hidden" name="rollId" value={artwork.id} />
        <Button
          type="submit"
          variant="ghost"
          size="icon-lg"
          className="text-muted-foreground hover:text-destructive size-11 shrink-0"
          aria-label={`Remove ${artwork.recipe} seed ${artwork.seed} from ${collection.name}`}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </Form>
    </li>
  );
}

export function CollectionDetailView({
  collection,
  artworks,
  result
}: {
  collection: CollectionDetail;
  artworks: ArtworkSummary[];
  result?: CollectionActionResult | null;
}) {
  const navigation = useNavigation();
  const [viewing, setViewing] = useState<string | null>(null);
  const busy = navigation.state !== 'idle';
  const assigned = new Set(collection.artworks.map((artwork) => artwork.id));
  const available = artworks.filter((artwork) => !assigned.has(artwork.id));

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <RollViewer rolls={collection.artworks} openId={viewing} onOpenChange={setViewing} />
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={COLLECTIONS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Collections
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{collection.name}</h1>
          <Badge variant="secondary">{collectionArtworkCount(collection.artworkCount)}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          A style series. Rename it, edit its listing tags and keywords, and assign rolled artworks. Deleting
          the collection never deletes a roll.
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

      <section aria-labelledby="collection-details-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="collection-details-heading" className="text-sm font-medium">
            Collection details
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Tags name the look. Keywords are the search phrases for a listing. Separate items with commas or
            new lines; leaving either blank is fine.
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save" />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="collection-name">Name</Label>
              <Input
                id="collection-name"
                name="name"
                required
                maxLength={COLLECTION_NAME_MAX}
                defaultValue={collection.name}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="collection-tags">Tags</Label>
              <Input
                id="collection-tags"
                name="tags"
                maxLength={COLLECTION_TAGS_MAX * 42}
                defaultValue={collectionListText(collection.tags)}
                placeholder="nursery, botanical, earth tones"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="collection-description">Description</Label>
              <Textarea
                id="collection-description"
                name="description"
                rows={3}
                maxLength={COLLECTION_DESCRIPTION_MAX}
                defaultValue={collection.description}
                placeholder="What ties these pieces together?"
                className="text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="collection-keywords">Keywords</Label>
              <Input
                id="collection-keywords"
                name="keywords"
                maxLength={COLLECTION_KEYWORDS_MAX * 62}
                defaultValue={collectionListText(collection.keywords)}
                placeholder="nursery wall art, neutral printable, woodland animal print"
                className="min-h-11 text-base"
              />
            </div>
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save collection
            </Button>
          </div>
        </Form>
      </section>

      <section
        aria-labelledby="collection-artworks-heading"
        className="flex min-w-0 flex-col gap-3 border-t pt-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="collection-artworks-heading" className="text-sm font-medium">
            Artworks
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            One roll can sit in many collections, and a collection can hold many rolls.
          </p>
        </div>

        {collection.artworks.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            No artworks in this collection yet. Add one below.
          </p>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
            {collection.artworks.map((artwork) => (
              <AssignedArtwork
                key={artwork.id}
                collection={collection}
                artwork={artwork}
                onExpand={setViewing}
              />
            ))}
          </ul>
        )}

        {available.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            {artworks.length === 0
              ? 'No rolled artworks exist yet. Roll one in the Lab and assign it here.'
              : 'Every artwork is already in this collection.'}
          </p>
        ) : (
          <Form method="post" className="flex min-w-0 flex-col gap-3 rounded-lg border p-3 md:p-4">
            <input type="hidden" name="intent" value="add-artwork" />
            <h3 className="text-sm font-medium">Add an artwork</h3>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="collection-artwork">Artwork</Label>
              <select
                id="collection-artwork"
                name="rollId"
                required
                defaultValue={available[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {available.map((artwork) => (
                  <option key={artwork.id} value={artwork.id}>
                    {artwork.recipe} · {artwork.seed}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Button type="submit" className="min-h-11" disabled={busy}>
                <Plus aria-hidden="true" />
                Add to collection
              </Button>
            </div>
          </Form>
        )}
      </section>

      <section
        aria-labelledby="delete-collection-heading"
        className="flex min-w-0 flex-col gap-2 border-t pt-6"
      >
        <h2 id="delete-collection-heading" className="text-sm font-medium">
          Delete collection
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the collection and its assignments. Its artworks stay in the catalog, along with their
          stars, notes, and files.
        </p>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <Button
            type="submit"
            variant="outline"
            className="text-destructive hover:text-destructive min-h-11"
            disabled={busy}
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
            Delete this collection
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(collection.createdAt)}</p>
    </main>
  );
}
