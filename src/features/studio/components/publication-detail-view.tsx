import { formatCreated } from '@features/rolls/components/roll-time';
import { type ArtworkSummary, artworkPath } from '@shared/studio/artworks';
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_VARIANT_RESULT_LABELS,
  campaignPath,
  formatMetricValue
} from '@shared/studio/campaigns';
import { type OfferSummary, offerPath } from '@shared/studio/offers';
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
  PUBLICATIONS_PATH,
  type PublicationActionResult,
  type PublicationDetail
} from '@shared/studio/publications';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export function PublicationDetailView({
  publication,
  offers,
  artworks,
  result
}: {
  publication: PublicationDetail;
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  result?: PublicationActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';
  const subject = publication.offerId ? 'offer' : 'artwork';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={PUBLICATIONS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Publications
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{publication.channel}</h1>
          <Badge variant="secondary">{publication.type}</Badge>
          <Badge variant="outline">{PUBLICATION_STATUS_LABELS[publication.status]}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          Manual tracking for a channel listing or promo. Edit the fields below. Deleting this publication
          never deletes the linked offer or artwork.
        </p>
        <p className="text-muted-foreground text-sm">
          Published item:{' '}
          {publication.offerId ? (
            <Link
              to={offerPath(publication.offerId)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.subjectLabel}
            </Link>
          ) : publication.rollId ? (
            <Link
              to={artworkPath(publication.rollId)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.subjectLabel}
            </Link>
          ) : (
            publication.subjectLabel
          )}
          {publication.targetOfferId && publication.targetOfferLabel ? (
            <>
              {' '}
              · promo target{' '}
              <Link
                to={offerPath(publication.targetOfferId)}
                className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {publication.targetOfferLabel}
              </Link>
            </>
          ) : null}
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

      <section aria-labelledby="publication-details-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="publication-details-heading" className="text-sm font-medium">
            Publication details
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Price, fees, and net are notes you type in. {PUBLICATION_FEE_HELP}
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save" />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-channel">Channel</Label>
              <Input
                id="publication-channel"
                name="channel"
                required
                maxLength={PUBLICATION_CHANNEL_MAX}
                defaultValue={publication.channel}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-type">Type</Label>
              <select
                id="publication-type"
                name="type"
                defaultValue={publication.type}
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
                defaultValue={subject}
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
              <select
                id="publication-offer"
                name="offerId"
                defaultValue={publication.offerId ?? offers[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-artwork">Artwork</Label>
              <select
                id="publication-artwork"
                name="rollId"
                defaultValue={publication.rollId ?? artworks[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {artworks.map((artwork) => (
                  <option key={artwork.id} value={artwork.id}>
                    {artwork.recipe} · {artwork.seed}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-target-offer">Promo target offer</Label>
              <select
                id="publication-target-offer"
                name="targetOfferId"
                defaultValue={publication.targetOfferId ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                <option value="">None</option>
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-status">Status</Label>
              <select
                id="publication-status"
                name="status"
                defaultValue={publication.status}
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
                defaultValue={publication.url ?? ''}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-published-at">Published date</Label>
              <Input
                id="publication-published-at"
                name="publishedAt"
                type="date"
                defaultValue={formatPublicationDateInput(publication.publishedAt)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-renews-at">Renewal or expiry date</Label>
              <Input
                id="publication-renews-at"
                name="renewsAt"
                type="date"
                defaultValue={formatPublicationDateInput(publication.renewsAt)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-price">Price (USD)</Label>
              <Input
                id="publication-price"
                name="price"
                inputMode="decimal"
                defaultValue={formatPublicationPriceInput(publication.priceCents)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-fees">Fees (USD)</Label>
              <Input
                id="publication-fees"
                name="fees"
                inputMode="decimal"
                defaultValue={formatPublicationPriceInput(publication.feesCents)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-net">Net (USD)</Label>
              <Input
                id="publication-net"
                name="net"
                inputMode="decimal"
                defaultValue={formatPublicationPriceInput(publication.netCents)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-referral">Referral or UTM tag</Label>
              <Input
                id="publication-referral"
                name="referralTag"
                maxLength={PUBLICATION_REFERRAL_TAG_MAX}
                defaultValue={publication.referralTag ?? ''}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-visits">Visits / views</Label>
              <Input
                id="publication-visits"
                name="visits"
                inputMode="numeric"
                defaultValue={String(publication.visits)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-favorites">Favorites</Label>
              <Input
                id="publication-favorites"
                name="favorites"
                inputMode="numeric"
                defaultValue={String(publication.favorites)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-orders">Orders</Label>
              <Input
                id="publication-orders"
                name="orders"
                inputMode="numeric"
                defaultValue={String(publication.orders)}
                className="min-h-11 text-base"
              />
            </div>
            <div key={`${publication.id}:${publication.clicks}`} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="publication-clicks">Clicks</Label>
              <input type="hidden" name="clicksAtLoad" value={publication.clicks} />
              <Input
                id="publication-clicks"
                name="clicks"
                inputMode="numeric"
                defaultValue={String(publication.clicks)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="publication-notes">Notes</Label>
              <Textarea
                id="publication-notes"
                name="notes"
                rows={3}
                maxLength={PUBLICATION_NOTES_MAX}
                defaultValue={publication.notes ?? ''}
                className="text-base"
              />
            </div>
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save publication
            </Button>
          </div>
        </Form>
      </section>

      <section
        aria-labelledby="publication-campaigns-heading"
        className="flex min-w-0 flex-col gap-3 border-t pt-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="publication-campaigns-heading" className="text-sm font-medium">
            Campaigns
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Creative variants that link this publication for reference numbers only.
          </p>
        </div>
        {publication.campaigns.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            Not linked to any campaign variant. Open{' '}
            <Link
              to="/campaigns"
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Campaigns
            </Link>{' '}
            to attach it.
          </p>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
            {publication.campaigns.map((link) => (
              <li
                key={link.variantId}
                className="bg-card flex min-w-0 flex-col gap-1 rounded-lg border p-2.5"
              >
                <Link
                  to={campaignPath(link.campaignId)}
                  className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {link.campaignName}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {link.angleName} · {CAMPAIGN_STATUS_LABELS[link.campaignStatus]} ·{' '}
                  {CAMPAIGN_VARIANT_RESULT_LABELS[link.result]} · {link.metricLabel}{' '}
                  {formatMetricValue(link.metricValue)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="delete-publication-heading"
        className="flex min-w-0 flex-col gap-2 border-t pt-6"
      >
        <h2 id="delete-publication-heading" className="text-sm font-medium">
          Delete publication
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the channel listing record only. The linked offer and artwork stay in Studio.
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
                  `Delete the “${publication.channel}” publication? The linked offer or artwork stays.`
                )
              ) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete this publication
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(publication.createdAt)}</p>
    </main>
  );
}
