import { formatCreated } from '@features/rolls/components/roll-time';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { OfferSummary } from '@shared/studio/offers';
import {
  formatPublicationMoney,
  PUBLICATION_CHANNEL_MAX,
  PUBLICATION_FEE_HELP,
  PUBLICATION_NOTES_MAX,
  PUBLICATION_REFERRAL_TAG_MAX,
  PUBLICATION_STATUS_LABELS,
  PUBLICATION_STATUSES,
  PUBLICATION_TYPES,
  PUBLICATION_URL_MAX,
  type PublicationActionResult,
  type PublicationSummary,
  publicationCardMeta,
  publicationPath
} from '@shared/studio/publications';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function PublicationCard({ publication }: { publication: PublicationSummary }) {
  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={publicationPath(publication.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.channel}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {publicationCardMeta(publication)} · {publication.subjectLabel} ·{' '}
            {formatPublicationMoney(publication.priceCents)} · updated {formatCreated(publication.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="publicationId" value={publication.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${publication.channel} publication`}
            onClick={(event) => {
              if (
                !window.confirm(
                  `Delete the “${publication.channel}” publication? The linked offer or artwork stays.`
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
        {publication.notes || 'No notes yet.'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary">{publication.type}</Badge>
        <Badge variant="outline">{PUBLICATION_STATUS_LABELS[publication.status]}</Badge>
        {publication.targetOfferLabel ? (
          <Badge variant="outline">promo → {publication.targetOfferLabel}</Badge>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">
        Visits {publication.visits} · Favorites {publication.favorites} · Orders {publication.orders} · Clicks{' '}
        {publication.clicks}
      </p>
    </li>
  );
}

export function PublicationsList({
  publications,
  offers,
  artworks,
  result
}: {
  publications: PublicationSummary[];
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  result?: PublicationActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';
  const canCreate = offers.length > 0 || artworks.length > 0;

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Publications</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Channel listings and promos for one offer or one artwork. Enter price, fees, net, and metrics by
          hand — there is no storefront sync or checkout here.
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
        aria-labelledby="new-publication-heading"
      >
        <input type="hidden" name="intent" value="create" />
        <div className="flex flex-col gap-1">
          <h2 id="new-publication-heading" className="text-sm font-medium">
            New publication
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Publish exactly one offer or artwork on a channel. A promo also needs the offer it sends traffic
            to.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-channel">Channel</Label>
            <Input
              id="publication-channel"
              name="channel"
              required
              maxLength={PUBLICATION_CHANNEL_MAX}
              placeholder="Gumroad, Etsy, X, print shop…"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-type">Type</Label>
            <select
              id="publication-type"
              name="type"
              defaultValue="sale"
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
              defaultValue={offers.length > 0 ? 'offer' : 'artwork'}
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
            {offers.length === 0 ? (
              <p className="text-muted-foreground text-sm leading-6">No offers yet. Create one in Offers.</p>
            ) : (
              <select
                id="publication-offer"
                name="offerId"
                defaultValue={offers[0]?.id ?? ''}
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
            {artworks.length === 0 ? (
              <p className="text-muted-foreground text-sm leading-6">
                No rolled artworks yet. Roll one in the Lab.
              </p>
            ) : (
              <select
                id="publication-artwork"
                name="rollId"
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
            <Label htmlFor="publication-target-offer">Promo target offer</Label>
            {offers.length === 0 ? (
              <p className="text-muted-foreground text-sm leading-6">Needed only when type is promo.</p>
            ) : (
              <select
                id="publication-target-offer"
                name="targetOfferId"
                defaultValue=""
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
            <p className="text-muted-foreground text-xs">Required for promo. Ignored for sale.</p>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-status">Status</Label>
            <select
              id="publication-status"
              name="status"
              defaultValue="draft"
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
              placeholder="https://…"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-published-at">Published date</Label>
            <Input
              id="publication-published-at"
              name="publishedAt"
              type="date"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-renews-at">Renewal or expiry date</Label>
            <Input id="publication-renews-at" name="renewsAt" type="date" className="min-h-11 text-base" />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-price">Price (USD)</Label>
            <Input
              id="publication-price"
              name="price"
              inputMode="decimal"
              placeholder="12.99"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-fees">Fees (USD)</Label>
            <Input
              id="publication-fees"
              name="fees"
              inputMode="decimal"
              placeholder="1.80"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-net">Net (USD)</Label>
            <Input
              id="publication-net"
              name="net"
              inputMode="decimal"
              placeholder="11.19"
              className="min-h-11 text-base"
            />
            <p className="text-muted-foreground text-xs">{PUBLICATION_FEE_HELP}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-referral">Referral or UTM tag</Label>
            <Input
              id="publication-referral"
              name="referralTag"
              maxLength={PUBLICATION_REFERRAL_TAG_MAX}
              placeholder="utm_source=x"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-visits">Visits / views</Label>
            <Input
              id="publication-visits"
              name="visits"
              inputMode="numeric"
              defaultValue="0"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-favorites">Favorites</Label>
            <Input
              id="publication-favorites"
              name="favorites"
              inputMode="numeric"
              defaultValue="0"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-orders">Orders</Label>
            <Input
              id="publication-orders"
              name="orders"
              inputMode="numeric"
              defaultValue="0"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="publication-clicks">Clicks</Label>
            <Input
              id="publication-clicks"
              name="clicks"
              inputMode="numeric"
              defaultValue="0"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="publication-notes">Notes</Label>
            <Textarea
              id="publication-notes"
              name="notes"
              rows={2}
              maxLength={PUBLICATION_NOTES_MAX}
              placeholder="Listing notes, promo copy reminders…"
              className="text-base"
            />
          </div>
        </div>
        <div>
          <Button type="submit" className="min-h-11" disabled={busy || !canCreate}>
            <Plus aria-hidden="true" />
            Create publication
          </Button>
        </div>
      </Form>

      {publications.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Megaphone className="size-4" aria-hidden="true" />
            No publications yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Create one above for a Gumroad listing, Etsy shop, X promo, or print shop. Deleting a publication
            never deletes the offer or roll.
          </p>
        </div>
      ) : (
        <section aria-labelledby="publications-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="publications-heading" className="text-sm font-medium">
            All publications
          </h2>
          <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
            {publications.map((publication) => (
              <PublicationCard key={publication.id} publication={publication} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground text-xs">
        {publications.length} {publications.length === 1 ? 'publication' : 'publications'}, newest first.
      </p>
    </main>
  );
}
