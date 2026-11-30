import { formatCreated } from '@features/rolls/components/roll-time';
import type { ArtworkSummary } from '@shared/studio/artworks';
import {
  formatOfferPrice,
  OFFER_COMPLIANCE_LABELS,
  OFFER_COMPLIANCE_STATUSES,
  OFFER_DESCRIPTION_MAX,
  OFFER_FORMATS,
  OFFER_LICENSES,
  OFFER_NAME_MAX,
  OFFER_SIZE_SET_MAX,
  type OfferActionResult,
  type OfferSummary,
  offerArtworkCount,
  offerPath
} from '@shared/studio/offers';
import { Package, Plus, Trash2 } from 'lucide-react';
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

function OfferCard({ offer }: { offer: OfferSummary }) {
  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={offerPath(offer.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {offer.name}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {offerArtworkCount(offer.artworkCount)} · {offer.format} · {offer.license} ·{' '}
            {formatOfferPrice(offer.basePriceCents, offer.currency)} · updated{' '}
            {formatCreated(offer.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="offerId" value={offer.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${offer.name}`}
            onClick={(event) => {
              if (!window.confirm(`Delete the “${offer.name}” offer? Its artworks stay in the catalog.`)) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Form>
      </div>
      <p className="text-muted-foreground min-w-0 text-sm leading-6 break-words">
        {offer.description || 'No description yet.'}
      </p>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-muted-foreground text-xs font-medium">Size set</p>
        <ChipList items={offer.sizeSet} empty="No sizes yet." />
      </div>
      <p className="text-muted-foreground text-xs">
        Compliance: {offer.complianceStatus ? OFFER_COMPLIANCE_LABELS[offer.complianceStatus] : 'None'}
      </p>
    </li>
  );
}

export function OffersList({
  offers,
  artworks,
  result
}: {
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  result?: OfferActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Offers</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Sellable packs built from one or more rolled artworks. Enter format, license, sizes, an optional
          compliance note, and a base price by hand. The price is stored only — nothing is charged here.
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
        aria-labelledby="new-offer-heading"
      >
        <input type="hidden" name="intent" value="create" />
        <div className="flex flex-col gap-1">
          <h2 id="new-offer-heading" className="text-sm font-medium">
            New offer
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            An offer needs at least one artwork. You can add more artworks after it exists.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-name">Name</Label>
            <Input
              id="offer-name"
              name="name"
              required
              maxLength={OFFER_NAME_MAX}
              placeholder="Nursery digital pack"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-artwork">Artwork</Label>
            {artworks.length === 0 ? (
              <p className="text-muted-foreground text-sm leading-6">
                No rolled artworks exist yet. Roll one in the Lab, then create an offer.
              </p>
            ) : (
              <select
                id="offer-artwork"
                name="rollId"
                required
                defaultValue={artworks[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {artworks.map((artwork) => (
                  <option key={artwork.id} value={artwork.id}>
                    {artwork.recipe} · {artwork.seed}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-format">Format</Label>
            <select
              id="offer-format"
              name="format"
              defaultValue="digital"
              className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
            >
              {OFFER_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-license">License</Label>
            <select
              id="offer-license"
              name="license"
              defaultValue="personal"
              className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
            >
              {OFFER_LICENSES.map((license) => (
                <option key={license} value={license}>
                  {license}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-size-set">Size set</Label>
            <Input
              id="offer-size-set"
              name="sizeSet"
              maxLength={OFFER_SIZE_SET_MAX * 42}
              placeholder="5x7, 8x10, 11x14"
              className="min-h-11 text-base"
            />
            <p className="text-muted-foreground text-xs">
              Up to {OFFER_SIZE_SET_MAX} standard sizes. Blank is fine.
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-base-price">Base price (USD)</Label>
            <Input
              id="offer-base-price"
              name="basePrice"
              inputMode="decimal"
              placeholder="12.99"
              className="min-h-11 text-base"
            />
            <p className="text-muted-foreground text-xs">Stored only. Nothing is charged in the app.</p>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="offer-description">Description</Label>
            <Textarea
              id="offer-description"
              name="description"
              rows={2}
              maxLength={OFFER_DESCRIPTION_MAX}
              placeholder="What does this pack include?"
              className="text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="offer-compliance">Compliance status</Label>
            <select
              id="offer-compliance"
              name="complianceStatus"
              defaultValue=""
              className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
            >
              <option value="">None</option>
              {OFFER_COMPLIANCE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {OFFER_COMPLIANCE_LABELS[status]}
                </option>
              ))}
            </select>
            <p className="text-muted-foreground text-xs">
              For a future physical product review. Leave blank for digital packs.
            </p>
          </div>
        </div>
        <div>
          <Button type="submit" className="min-h-11" disabled={busy || artworks.length === 0}>
            <Plus aria-hidden="true" />
            Create offer
          </Button>
        </div>
      </Form>

      {offers.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Package className="size-4" aria-hidden="true" />
            No offers yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Create one above with at least one artwork. Deleting an offer never deletes your rolls.
          </p>
        </div>
      ) : (
        <section aria-labelledby="offers-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="offers-heading" className="text-sm font-medium">
            All offers
          </h2>
          <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
            {offers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground text-xs">
        {offers.length} {offers.length === 1 ? 'offer' : 'offers'}, A to Z.
      </p>
    </main>
  );
}
