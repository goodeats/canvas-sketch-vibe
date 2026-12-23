import type { ArtworkSummary } from '@shared/studio/artworks';
import type { OfferSummary } from '@shared/studio/offers';
import {
  formatPublicationDateInput,
  formatPublicationPriceInput,
  PUBLICATION_CHANNEL_MAX,
  PUBLICATION_FEE_HELP,
  PUBLICATION_NOTES_MAX,
  PUBLICATION_REFERRAL_TAG_MAX,
  PUBLICATION_STATUS_LABELS,
  PUBLICATION_STATUSES,
  PUBLICATION_TYPES,
  PUBLICATION_URL_MAX,
  type PublicationDetail
} from '@shared/studio/publications';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export function PublicationFields({
  offers,
  artworks,
  publication
}: {
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  publication: PublicationDetail | null;
}) {
  const hasOffer = publication ? Boolean(publication.offerId) : offers.length > 0;
  return (
    <div className="grid min-w-0 gap-3 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-channel">Channel</Label>
        <Input
          id="publication-channel"
          name="channel"
          required
          maxLength={PUBLICATION_CHANNEL_MAX}
          defaultValue={publication?.channel}
          placeholder={publication ? undefined : 'Gumroad, Etsy, X, print shop…'}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-type">Type</Label>
        <select
          id="publication-type"
          name="type"
          defaultValue={publication?.type ?? 'sale'}
          className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
        >
          {PUBLICATION_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-subject">Published item</Label>
        <select
          id="publication-subject"
          name="subject"
          defaultValue={hasOffer ? 'offer' : 'artwork'}
          className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
        >
          <option value="offer" disabled={offers.length === 0}>
            Offer
          </option>
          <option value="artwork" disabled={artworks.length === 0}>
            Artwork
          </option>
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-offer">Offer</Label>
        {!publication && offers.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">No offers yet. Create one in Offers.</p>
        ) : (
          <select
            id="publication-offer"
            name="offerId"
            defaultValue={publication?.offerId ?? offers[0]?.id ?? ''}
            className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
          >
            {offers.map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-artwork">Artwork</Label>
        {!publication && artworks.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            No rolled artworks yet. Roll one in the Lab.
          </p>
        ) : (
          <select
            id="publication-artwork"
            name="rollId"
            defaultValue={publication?.rollId ?? artworks[0]?.id ?? ''}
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
        <Label htmlFor="publication-target-offer">Promo target offer</Label>
        {!publication && offers.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">Needed only when type is promo.</p>
        ) : (
          <select
            id="publication-target-offer"
            name="targetOfferId"
            defaultValue={publication?.targetOfferId ?? ''}
            className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
          >
            <option value="">None</option>
            {offers.map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.name}
              </option>
            ))}
          </select>
        )}
        {!publication && (
          <p className="text-muted-foreground text-xs">Required for promo. Ignored for sale.</p>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-status">Status</Label>
        <select
          id="publication-status"
          name="status"
          defaultValue={publication?.status ?? 'draft'}
          className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
        >
          {PUBLICATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {PUBLICATION_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-url">URL</Label>
        <Input
          id="publication-url"
          name="url"
          maxLength={PUBLICATION_URL_MAX}
          defaultValue={publication ? (publication.url ?? '') : undefined}
          placeholder={publication ? undefined : 'https://…'}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-published-at">Published date</Label>
        <Input
          id="publication-published-at"
          name="publishedAt"
          defaultValue={publication ? formatPublicationDateInput(publication.publishedAt) : undefined}
          type="date"
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-renews-at">Renewal or expiry date</Label>
        <Input
          id="publication-renews-at"
          name="renewsAt"
          type="date"
          defaultValue={publication ? formatPublicationDateInput(publication.renewsAt) : undefined}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-price">Price (USD)</Label>
        <Input
          id="publication-price"
          name="price"
          inputMode="decimal"
          defaultValue={publication ? formatPublicationPriceInput(publication.priceCents) : undefined}
          placeholder={publication ? undefined : '12.99'}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-fees">Fees (USD)</Label>
        <Input
          id="publication-fees"
          name="fees"
          inputMode="decimal"
          defaultValue={publication ? formatPublicationPriceInput(publication.feesCents) : undefined}
          placeholder={publication ? undefined : '1.80'}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-net">Net (USD)</Label>
        <Input
          id="publication-net"
          name="net"
          inputMode="decimal"
          defaultValue={publication ? formatPublicationPriceInput(publication.netCents) : undefined}
          placeholder={publication ? undefined : '11.19'}
          className="min-h-11 text-base"
        />
        {!publication && <p className="text-muted-foreground text-xs">{PUBLICATION_FEE_HELP}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-referral">Referral or UTM tag</Label>
        <Input
          id="publication-referral"
          name="referralTag"
          maxLength={PUBLICATION_REFERRAL_TAG_MAX}
          defaultValue={publication ? (publication.referralTag ?? '') : undefined}
          placeholder={publication ? undefined : 'utm_source=x'}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-visits">Visits / views</Label>
        <Input
          id="publication-visits"
          name="visits"
          inputMode="numeric"
          defaultValue={String(publication?.visits ?? 0)}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-favorites">Favorites</Label>
        <Input
          id="publication-favorites"
          name="favorites"
          inputMode="numeric"
          defaultValue={String(publication?.favorites ?? 0)}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="publication-orders">Orders</Label>
        <Input
          id="publication-orders"
          name="orders"
          inputMode="numeric"
          defaultValue={String(publication?.orders ?? 0)}
          className="min-h-11 text-base"
        />
      </div>
      <div
        key={publication ? `${publication.id}:${publication.clicks}` : undefined}
        className="flex min-w-0 flex-col gap-1.5"
      >
        <Label htmlFor="publication-clicks">Clicks</Label>
        {publication && <input type="hidden" name="clicksAtLoad" value={publication.clicks} />}
        <Input
          id="publication-clicks"
          name="clicks"
          inputMode="numeric"
          defaultValue={String(publication?.clicks ?? 0)}
          className="min-h-11 text-base"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
        <Label htmlFor="publication-notes">Notes</Label>
        <Textarea
          id="publication-notes"
          name="notes"
          rows={publication ? 3 : 2}
          maxLength={PUBLICATION_NOTES_MAX}
          defaultValue={publication ? (publication.notes ?? '') : undefined}
          placeholder={publication ? undefined : 'Listing notes, promo copy reminders…'}
          className="text-base"
        />
      </div>
    </div>
  );
}
