import { formatCreated } from '@features/rolls/components/roll-time';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
import { type ArtworkSummary, artworkPath } from '@shared/studio/artworks';
import { CAMPAIGN_STATUS_LABELS, campaignPath, campaignVariantCount } from '@shared/studio/campaigns';
import {
  formatOfferPriceInput,
  OFFER_COMPLIANCE_LABELS,
  OFFER_COMPLIANCE_STATUSES,
  OFFER_DESCRIPTION_MAX,
  OFFER_FORMATS,
  OFFER_LICENSES,
  OFFER_NAME_MAX,
  OFFER_SIZE_SET_MAX,
  OFFERS_PATH,
  type OfferActionResult,
  type OfferDetail,
  offerArtworkCount,
  offerSizeSetText
} from '@shared/studio/offers';
import { PUBLICATION_STATUS_LABELS, publicationPath } from '@shared/studio/publications';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ExportSheetTrigger } from '@/features/export/export-sheet';

function AssignedArtwork({
  offer,
  artwork,
  canRemove,
  onExpand
}: {
  offer: OfferDetail;
  artwork: OfferDetail['artworks'][number];
  onExpand: (id: string) => void;
  canRemove: boolean;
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
      <div className="flex shrink-0 items-start gap-1">
        <RollViewerButton roll={artwork} onOpen={onExpand} />
        <ExportSheetTrigger
          className="min-h-11"
          label="Export"
          target={{
            kind: 'roll',
            rollId: artwork.id,
            title: artwork.recipe,
            seed: artwork.seed,
            canvasWidth: artwork.canvasWidth,
            canvasHeight: artwork.canvasHeight
          }}
        />
        {canRemove ? (
          <Form method="post">
            <input type="hidden" name="intent" value="remove-artwork" />
            <input type="hidden" name="rollId" value={artwork.id} />
            <Button
              type="submit"
              variant="ghost"
              size="icon-lg"
              className="text-muted-foreground hover:text-destructive size-11 shrink-0"
              aria-label={`Remove ${artwork.recipe} seed ${artwork.seed} from ${offer.name}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </Form>
        ) : (
          <span className="text-muted-foreground sr-only">Last artwork cannot be removed</span>
        )}
      </div>
    </li>
  );
}

export function OfferDetailView({
  offer,
  artworks,
  result
}: {
  offer: OfferDetail;
  artworks: ArtworkSummary[];
  result?: OfferActionResult | null;
}) {
  const navigation = useNavigation();
  const [viewing, setViewing] = useState<string | null>(null);
  const busy = navigation.state !== 'idle';
  const assigned = new Set(offer.artworks.map((artwork) => artwork.id));
  const available = artworks.filter((artwork) => !assigned.has(artwork.id));
  const canRemove = offer.artworks.length > 1;

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <RollViewer rolls={offer.artworks} openId={viewing} onOpenChange={setViewing} />
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={OFFERS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Offers
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{offer.name}</h1>
          <Badge variant="secondary">{offerArtworkCount(offer.artworkCount)}</Badge>
          <Badge variant="outline">{offer.format}</Badge>
          <Badge variant="outline">{offer.license}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          A sellable pack. Edit its fields and assign rolled artworks. An offer always keeps at least one
          artwork, and deleting the offer never deletes a roll.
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

      <section aria-labelledby="offer-details-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="offer-details-heading" className="text-sm font-medium">
            Offer details
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Format and license describe the pack. Size set is the standard sizes it ships. Compliance is for a
            future physical review. Base price is stored only.
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save" />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="offer-name">Name</Label>
              <Input
                id="offer-name"
                name="name"
                required
                maxLength={OFFER_NAME_MAX}
                defaultValue={offer.name}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="offer-base-price">Base price (USD)</Label>
              <Input
                id="offer-base-price"
                name="basePrice"
                inputMode="decimal"
                defaultValue={formatOfferPriceInput(offer.basePriceCents)}
                placeholder="12.99"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="offer-format">Format</Label>
              <select
                id="offer-format"
                name="format"
                defaultValue={offer.format}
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
                defaultValue={offer.license}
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
                defaultValue={offerSizeSetText(offer.sizeSet)}
                placeholder="5x7, 8x10, 11x14"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="offer-compliance">Compliance status</Label>
              <select
                id="offer-compliance"
                name="complianceStatus"
                defaultValue={offer.complianceStatus ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                <option value="">None</option>
                {OFFER_COMPLIANCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {OFFER_COMPLIANCE_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="offer-description">Description</Label>
              <Textarea
                id="offer-description"
                name="description"
                rows={3}
                maxLength={OFFER_DESCRIPTION_MAX}
                defaultValue={offer.description}
                placeholder="What does this pack include?"
                className="text-base"
              />
            </div>
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save offer
            </Button>
          </div>
        </Form>
      </section>

      <section aria-labelledby="offer-artworks-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="offer-artworks-heading" className="text-sm font-medium">
            Artworks
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            An offer always includes at least one artwork. Removing an artwork never deletes the roll.
          </p>
        </div>

        <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
          {offer.artworks.map((artwork) => (
            <AssignedArtwork
              key={artwork.id}
              offer={offer}
              artwork={artwork}
              canRemove={canRemove}
              onExpand={setViewing}
            />
          ))}
        </ul>

        {available.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            {artworks.length === 0
              ? 'No rolled artworks exist yet. Roll one in the Lab and assign it here.'
              : 'Every artwork is already in this offer.'}
          </p>
        ) : (
          <Form method="post" className="flex min-w-0 flex-col gap-3 rounded-lg border p-3 md:p-4">
            <input type="hidden" name="intent" value="add-artwork" />
            <h3 className="text-sm font-medium">Add an artwork</h3>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="offer-artwork">Artwork</Label>
              <select
                id="offer-artwork"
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
                Add to offer
              </Button>
            </div>
          </Form>
        )}
      </section>

      <section
        aria-labelledby="offer-publications-heading"
        className="flex min-w-0 flex-col gap-3 border-t pt-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="offer-publications-heading" className="text-sm font-medium">
            Publications
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Channel listings that publish this offer, and promos that send traffic to it.
          </p>
        </div>
        {offer.publications.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            Not on any channel yet. Create a listing or promo in{' '}
            <Link
              to="/publications"
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Publications
            </Link>
            .
          </p>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
            {offer.publications.map((publication) => (
              <li
                key={publication.id}
                className="bg-card flex min-w-0 flex-col gap-1 rounded-lg border p-2.5"
              >
                <Link
                  to={publicationPath(publication.id)}
                  className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {publication.channel}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {publication.type} · {PUBLICATION_STATUS_LABELS[publication.status]}
                  {publication.targetOfferId === offer.id ? ' · promo target' : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="offer-campaigns-heading"
        className="flex min-w-0 flex-col gap-3 border-t pt-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="offer-campaigns-heading" className="text-sm font-medium">
            Campaigns
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Angle tests that package this offer with different copy, crop, or channel.
          </p>
        </div>
        {offer.campaigns.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            Not in any campaign yet. Start one in{' '}
            <Link
              to="/campaigns"
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Campaigns
            </Link>
            .
          </p>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
            {offer.campaigns.map((campaign) => (
              <li key={campaign.id} className="bg-card flex min-w-0 flex-col gap-1 rounded-lg border p-2.5">
                <Link
                  to={campaignPath(campaign.id)}
                  className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {campaign.name}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {CAMPAIGN_STATUS_LABELS[campaign.status]} · {campaignVariantCount(campaign.variantCount)} ·{' '}
                  {campaign.metricLabel}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="delete-offer-heading" className="flex min-w-0 flex-col gap-2 border-t pt-6">
        <h2 id="delete-offer-heading" className="text-sm font-medium">
          Delete offer
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the offer and its assignments. Its artworks stay in the catalog, along with their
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
              if (!window.confirm(`Delete the “${offer.name}” offer? Its artworks stay in the catalog.`)) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete this offer
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(offer.createdAt)}</p>
    </main>
  );
}
