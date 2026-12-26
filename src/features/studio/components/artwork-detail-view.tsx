import { formatCreated } from '@features/rolls/components/roll-time';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
import {
  ARTWORK_CURATION_NOTES_MAX,
  ARTWORKS_PATH,
  type ArtworkActionResult,
  type ArtworkDetail,
  type ArtworkVariant,
  variantLabel
} from '@shared/studio/artworks';
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_VARIANT_RESULT_LABELS,
  campaignPath,
  formatMetricValue
} from '@shared/studio/campaigns';
import { type CollectionSummary, collectionPath } from '@shared/studio/collections';
import { formatOfferPrice, type OfferSummary, offerPath } from '@shared/studio/offers';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ExportSheetTrigger } from '@/features/export/export-sheet';
import { SEED_HELP_TEXT } from '@/lib/seed-copy';

function ProvenanceRow({ label, children, title }: { label: string; children: ReactNode; title?: string }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2 border-b py-2 last:border-b-0">
      <dt className="text-muted-foreground text-xs leading-5" title={title}>
        {label}
      </dt>
      <dd className="min-w-0 text-sm leading-5 break-words">{children}</dd>
    </div>
  );
}

function VariantRow({ artwork, variant }: { artwork: ArtworkDetail; variant: ArtworkVariant }) {
  return (
    <li className="flex min-w-0 items-start justify-between gap-2 rounded-lg border p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium break-words">{variantLabel(variant)}</p>
        <p className="text-muted-foreground font-mono text-xs break-words">
          {variant.pixelWidth}×{variant.pixelHeight} px
          {variant.aspectRatio ? ` · ${variant.aspectRatio}` : ''}
          {variant.dpi ? ` · ${variant.dpi} DPI` : ''}
        </p>
        <p className="text-muted-foreground text-xs break-words">
          {variant.printSize || 'No print size entered'}
        </p>
      </div>
      <Form method="post">
        <input type="hidden" name="intent" value="delete-variant" />
        <input type="hidden" name="variantId" value={variant.id} />
        <Button
          type="submit"
          variant="ghost"
          size="icon-lg"
          className="text-muted-foreground hover:text-destructive size-11"
          aria-label={`Delete ${variantLabel(variant)} from ${artwork.recipe}`}
          onClick={(event) => {
            if (!window.confirm(`Delete the “${variantLabel(variant)}” variant? The roll stays.`)) {
              event.preventDefault();
            }
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </Form>
    </li>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-sm leading-6">{children}</p>;
}

export function ArtworkDetailView({
  artwork,
  collections,
  offers,
  result
}: {
  artwork: ArtworkDetail;
  collections: CollectionSummary[];
  offers: OfferSummary[];
  result?: ArtworkActionResult | null;
}) {
  const navigation = useNavigation();
  const [viewing, setViewing] = useState<string | null>(null);
  const busy = navigation.state !== 'idle';
  const assigned = new Set(artwork.collections.map((collection) => collection.id));
  const availableCollections = collections.filter((collection) => !assigned.has(collection.id));
  const assignedOffers = new Set(artwork.offers.map((offer) => offer.id));
  const availableOffers = offers.filter((offer) => !assignedOffers.has(offer.id));

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={ARTWORKS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Artworks
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{artwork.recipe}</h1>
          <Badge variant="secondary">Revision {artwork.revision}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          This is the same roll as in the creative feed. Provenance comes from the roll row; curation notes
          and file variants are the sell-side additions.
        </p>
        <ExportSheetTrigger
          className="min-h-11 w-fit"
          target={{
            kind: 'roll',
            rollId: artwork.id,
            title: artwork.recipe,
            seed: artwork.seed,
            canvasWidth: artwork.canvasWidth,
            canvasHeight: artwork.canvasHeight
          }}
        />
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

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <figure className="relative flex min-w-0 flex-col gap-2">
          <RollViewerButton
            roll={artwork}
            onOpen={setViewing}
            className="absolute top-2 right-2 bg-background/90"
          />
          <RollViewer rolls={[artwork]} openId={viewing} onOpenChange={setViewing} />
          <img
            src={`/api/rolls/${artwork.id}.png`}
            alt={`${artwork.recipe}, seed ${artwork.seed}`}
            className="w-full rounded-xl ring-1 ring-foreground/10"
          />
          <figcaption className="text-muted-foreground font-mono text-xs break-all">
            seed {artwork.seed} · engine {artwork.engineVersion}
          </figcaption>
        </figure>

        <section aria-labelledby="provenance-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="provenance-heading" className="text-sm font-medium">
            Provenance
          </h2>
          <dl className="min-w-0">
            <ProvenanceRow label="Seed" title={SEED_HELP_TEXT}>
              <span className="font-mono">{artwork.seed}</span>
            </ProvenanceRow>
            <ProvenanceRow label="Engine">
              <span className="font-mono">{artwork.engineVersion}</span>
            </ProvenanceRow>
            <ProvenanceRow label="Recipe">
              <span className="font-mono">{artwork.recipe}</span>
            </ProvenanceRow>
            <ProvenanceRow label="Revision">{artwork.revision}</ProvenanceRow>
            <ProvenanceRow label="Canvas">
              {artwork.canvasWidth}×{artwork.canvasHeight} px
            </ProvenanceRow>
            <ProvenanceRow label="Triangles">{artwork.itemCount}</ProvenanceRow>
            <ProvenanceRow label="Saved">{formatCreated(artwork.createdAt)}</ProvenanceRow>
            <ProvenanceRow label="Roll id">
              <span className="font-mono text-xs">{artwork.id}</span>
            </ProvenanceRow>
          </dl>
          <details className="rounded-lg border">
            <summary className="min-h-11 cursor-pointer px-3 py-2 text-sm font-medium">Recipe params</summary>
            <pre className="bg-muted max-h-80 overflow-auto p-3 text-xs whitespace-pre">
              {JSON.stringify(artwork.recipeJson, null, 2)}
            </pre>
          </details>
        </section>
      </div>

      <section aria-labelledby="curation-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="curation-heading" className="text-sm font-medium">
            Curation notes
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Human selection and authorship notes for copyright and provenance. Use them when the piece is
            posted on X or listed for sale.
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save-notes" />
          <Label htmlFor="curationNotes">Notes</Label>
          <Textarea
            id="curationNotes"
            name="curationNotes"
            defaultValue={artwork.curationNotes}
            maxLength={ARTWORK_CURATION_NOTES_MAX}
            rows={4}
            placeholder="Why this piece, what it belongs to, who made it, copyright note…"
            className="text-base"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save curation notes
            </Button>
            <span className="text-muted-foreground text-xs">Free text, entered by hand.</span>
          </div>
        </Form>
      </section>

      <section aria-labelledby="variants-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="variants-heading" className="text-sm font-medium">
            File variants
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Wallpaper packs and print-at-home files. Metadata only; the roll keeps the one original PNG.
          </p>
        </div>

        {artwork.variants.length === 0 ? (
          <EmptyNote>No file variants yet. Add one below.</EmptyNote>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-3 sm:grid-cols-2">
            {artwork.variants.map((variant) => (
              <VariantRow key={variant.id} artwork={artwork} variant={variant} />
            ))}
          </ul>
        )}

        <Form
          method="post"
          key={`add-variant-${artwork.variants.length}`}
          className="flex min-w-0 flex-col gap-3 rounded-lg border p-3 md:p-4"
        >
          <input type="hidden" name="intent" value="add-variant" />
          <h3 className="text-sm font-medium">Add a variant</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-pixel-width">Pixel width</Label>
              <Input
                id="variant-pixel-width"
                name="pixelWidth"
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                required
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-pixel-height">Pixel height</Label>
              <Input
                id="variant-pixel-height"
                name="pixelHeight"
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                required
                className="min-h-11 text-base"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-label">Label</Label>
              <Input
                id="variant-label"
                name="label"
                maxLength={80}
                placeholder="Phone wallpaper"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-aspect">Aspect ratio</Label>
              <Input
                id="variant-aspect"
                name="aspectRatio"
                maxLength={40}
                placeholder="9:16"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-print-size">Print size</Label>
              <Input
                id="variant-print-size"
                name="printSize"
                maxLength={80}
                placeholder="18 × 24 in"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="variant-dpi">DPI</Label>
              <Input
                id="variant-dpi"
                name="dpi"
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                placeholder="300"
                className="min-h-11 text-base"
              />
            </div>
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              <Plus aria-hidden="true" />
              Add variant
            </Button>
          </div>
        </Form>
      </section>

      <div className="grid min-w-0 gap-4 border-t pt-6 md:grid-cols-3">
        <section aria-labelledby="collections-heading" className="flex min-w-0 flex-col gap-2">
          <h2 id="collections-heading" className="text-sm font-medium">
            Collections
          </h2>
          {artwork.collections.length === 0 ? (
            <EmptyNote>Not in any collection yet.</EmptyNote>
          ) : (
            <ul className="flex list-none flex-col gap-1.5 text-sm">
              {artwork.collections.map((collection) => (
                <li key={collection.id} className="flex min-w-0 items-center justify-between gap-2">
                  <Link
                    to={collectionPath(collection.id)}
                    className="min-w-0 truncate underline-offset-4 hover:underline"
                  >
                    {collection.name}
                  </Link>
                  <Form method="post">
                    <input type="hidden" name="intent" value="remove-from-collection" />
                    <input type="hidden" name="collectionId" value={collection.id} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-lg"
                      className="text-muted-foreground hover:text-destructive size-11 shrink-0"
                      aria-label={`Remove from ${collection.name}`}
                      disabled={busy}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </Form>
                </li>
              ))}
            </ul>
          )}
          {availableCollections.length > 0 ? (
            <Form method="post" className="mt-1 flex min-w-0 flex-col gap-2">
              <input type="hidden" name="intent" value="add-to-collection" />
              <Label htmlFor="add-to-collection">Add to collection</Label>
              <select
                id="add-to-collection"
                name="collectionId"
                defaultValue={availableCollections[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {availableCollections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline" className="min-h-11" disabled={busy}>
                Add
              </Button>
            </Form>
          ) : (
            <p className="text-muted-foreground text-xs">
              {collections.length === 0
                ? 'No collections exist yet. Create one in Collections.'
                : 'This artwork is in every collection.'}
            </p>
          )}
        </section>
        <section aria-labelledby="offers-heading" className="flex min-w-0 flex-col gap-2">
          <h2 id="offers-heading" className="text-sm font-medium">
            Offers
          </h2>
          {artwork.offers.length === 0 ? (
            <EmptyNote>Not in any offer yet.</EmptyNote>
          ) : (
            <ul className="flex list-none flex-col gap-1.5 text-sm">
              {artwork.offers.map((offer) => (
                <li key={offer.id} className="flex min-w-0 items-center justify-between gap-2">
                  <Link
                    to={offerPath(offer.id)}
                    className="min-w-0 truncate underline-offset-4 hover:underline"
                  >
                    {offer.name}
                  </Link>
                  <Form method="post">
                    <input type="hidden" name="intent" value="remove-from-offer" />
                    <input type="hidden" name="offerId" value={offer.id} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-lg"
                      className="text-muted-foreground hover:text-destructive size-11 shrink-0"
                      aria-label={`Remove from ${offer.name}`}
                      disabled={busy}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </Form>
                </li>
              ))}
            </ul>
          )}
          {availableOffers.length > 0 ? (
            <Form method="post" className="mt-1 flex min-w-0 flex-col gap-2">
              <input type="hidden" name="intent" value="add-to-offer" />
              <Label htmlFor="add-to-offer">Add to offer</Label>
              <select
                id="add-to-offer"
                name="offerId"
                defaultValue={availableOffers[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {availableOffers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.name} · {formatOfferPrice(offer.basePriceCents, offer.currency)}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline" className="min-h-11" disabled={busy}>
                Add
              </Button>
            </Form>
          ) : (
            <p className="text-muted-foreground text-xs">
              {offers.length === 0
                ? 'No offers exist yet. Create one in Offers.'
                : 'This artwork is in every offer.'}
            </p>
          )}
        </section>
        <section aria-labelledby="publications-heading" className="flex min-w-0 flex-col gap-2">
          <h2 id="publications-heading" className="text-sm font-medium">
            Publications
          </h2>
          {artwork.publications.length === 0 ? (
            <EmptyNote>
              Not on any channel yet. Create a listing or promo in{' '}
              <Link
                to="/publications"
                className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Publications
              </Link>
              .
            </EmptyNote>
          ) : (
            <ul className="list-none text-sm">
              {artwork.publications.map((publication) => (
                <li key={publication.id} className="break-words">
                  <Link
                    to={`/publications/${encodeURIComponent(publication.id)}`}
                    className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {publication.channel}
                  </Link>{' '}
                  · {publication.type} · {publication.status}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="campaigns-heading" className="flex min-w-0 flex-col gap-2">
          <h2 id="campaigns-heading" className="text-sm font-medium">
            Campaigns
          </h2>
          {artwork.campaigns.length === 0 ? (
            <EmptyNote>
              Not featured in any campaign variant yet. Open{' '}
              <Link
                to="/campaigns"
                className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Campaigns
              </Link>{' '}
              to package this artwork with different angles.
            </EmptyNote>
          ) : (
            <ul className="list-none text-sm">
              {artwork.campaigns.map((link) => (
                <li key={link.variantId} className="break-words">
                  <Link
                    to={campaignPath(link.campaignId)}
                    className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {link.campaignName}
                  </Link>{' '}
                  · {link.angleName} · {CAMPAIGN_STATUS_LABELS[link.campaignStatus]} ·{' '}
                  {CAMPAIGN_VARIANT_RESULT_LABELS[link.result]} · {link.metricLabel}{' '}
                  {formatMetricValue(link.metricValue)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
