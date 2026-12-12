import { formatCreated } from '@features/rolls/components/roll-time';
import {
  CAMPAIGN_ANGLE_MAX,
  CAMPAIGN_CHANNEL_MAX,
  CAMPAIGN_CTA_MAX,
  CAMPAIGN_HYPOTHESIS_MAX,
  CAMPAIGN_LANDING_SLUG_MAX,
  CAMPAIGN_METRIC_LABEL_MAX,
  CAMPAIGN_NAME_MAX,
  CAMPAIGN_NOTES_MAX,
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_STOREFRONT_URL_MAX,
  CAMPAIGN_TEXT_MAX,
  CAMPAIGN_VARIANT_RESULT_LABELS,
  CAMPAIGN_VARIANT_RESULTS,
  CAMPAIGNS_PATH,
  type CampaignActionResult,
  type CampaignDetail,
  type CampaignVariant,
  campaignVariantCount,
  formatMetricValue
} from '@shared/studio/campaigns';
import { absoluteLandingUrl, landingPath } from '@shared/studio/landings';
import { type OfferSummary, offerPath } from '@shared/studio/offers';
import { type PublicationSummary, publicationPath } from '@shared/studio/publications';
import { ArrowLeft, ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function LandingLinkActions({ slug }: { slug: string }) {
  const [status, setStatus] = useState('');
  const href = absoluteLandingUrl(slug, typeof window !== 'undefined' ? window.location.origin : undefined);

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setStatus('Copied landing link.');
    } catch {
      setStatus('Could not copy the link.');
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button asChild variant="outline" className="min-h-11">
          <a href={landingPath(slug)} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden="true" />
            View landing
          </a>
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy()}>
          <Link2 aria-hidden="true" />
          Copy link
        </Button>
      </div>
      <code className="bg-muted/60 block rounded-md px-2 py-1 font-mono text-xs break-all">{href}</code>
      {status ? (
        <p role="status" className="text-muted-foreground text-xs">
          {status}
        </p>
      ) : null}
    </div>
  );
}

function VariantThumb({ variant }: { variant: CampaignVariant }) {
  if (!variant.featuredRollId) {
    return (
      <div className="bg-muted text-muted-foreground flex size-14 shrink-0 items-center justify-center rounded text-xs">
        —
      </div>
    );
  }
  return (
    <img
      src={`/api/rolls/${variant.featuredRollId}.png`}
      alt=""
      className="size-14 shrink-0 rounded object-cover ring-1 ring-foreground/10"
      loading="lazy"
    />
  );
}

function VariantRow({
  campaign,
  variant,
  publications
}: {
  campaign: CampaignDetail;
  variant: CampaignVariant;
  publications: PublicationSummary[];
}) {
  const linked = new Set(variant.publications.map((publication) => publication.id));
  const available = publications.filter((publication) => !linked.has(publication.id));
  const isWinner = campaign.winnerVariantId === variant.id;

  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl border p-3 md:p-4">
      <div className="flex min-w-0 flex-wrap items-start gap-3">
        <VariantThumb variant={variant} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="min-w-0 text-sm font-medium break-words">{variant.angleName}</h3>
            <Badge variant="outline">{CAMPAIGN_VARIANT_RESULT_LABELS[variant.result]}</Badge>
            {isWinner ? <Badge variant="secondary">Declared winner</Badge> : null}
          </div>
          <p className="text-muted-foreground text-xs">
            {variant.channel || 'No channel'} · {campaign.metricLabel}{' '}
            {formatMetricValue(variant.metricValue)}
            {variant.featuredRollLabel ? ` · ${variant.featuredRollLabel}` : ''}
            {variant.landingSlug ? ` · /o/${variant.landingSlug}` : ''}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete-variant" />
          <input type="hidden" name="variantId" value={variant.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete variant ${variant.angleName}`}
            onClick={(event) => {
              if (!window.confirm(`Delete the “${variant.angleName}” variant?`)) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Form>
      </div>

      <Form method="post" className="grid min-w-0 gap-3 md:grid-cols-2">
        <input type="hidden" name="intent" value="save-variant" />
        <input type="hidden" name="variantId" value={variant.id} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`angle-${variant.id}`}>Angle name</Label>
          <Input
            id={`angle-${variant.id}`}
            name="angleName"
            required
            maxLength={CAMPAIGN_ANGLE_MAX}
            defaultValue={variant.angleName}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`channel-${variant.id}`}>Channel</Label>
          <Input
            id={`channel-${variant.id}`}
            name="channel"
            maxLength={CAMPAIGN_CHANNEL_MAX}
            defaultValue={variant.channel ?? ''}
            placeholder="Gumroad, Etsy, X…"
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`featured-${variant.id}`}>Featured artwork</Label>
          <select
            id={`featured-${variant.id}`}
            name="featuredRollId"
            defaultValue={variant.featuredRollId ?? ''}
            className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
          >
            <option value="">None</option>
            {campaign.offerArtworks.map((artwork) => (
              <option key={artwork.id} value={artwork.id}>
                {artwork.recipe} · {artwork.seed}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`metric-${variant.id}`}>{campaign.metricLabel}</Label>
          <Input
            id={`metric-${variant.id}`}
            name="metricValue"
            inputMode="decimal"
            defaultValue={variant.metricValue ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`result-${variant.id}`}>Result</Label>
          <select
            id={`result-${variant.id}`}
            name="result"
            defaultValue={variant.result}
            className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
          >
            {CAMPAIGN_VARIANT_RESULTS.map((result) => (
              <option key={result} value={result}>
                {CAMPAIGN_VARIANT_RESULT_LABELS[result]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`slug-${variant.id}`}>Landing slug</Label>
          <Input
            id={`slug-${variant.id}`}
            name="landingSlug"
            maxLength={CAMPAIGN_LANDING_SLUG_MAX}
            defaultValue={variant.landingSlug ?? ''}
            placeholder="calm-nursery"
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`landing-live-${variant.id}`}>Landing published</Label>
          <label
            htmlFor={`landing-live-${variant.id}`}
            className="border-input bg-background flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm"
          >
            <input
              id={`landing-live-${variant.id}`}
              name="landingPublished"
              type="checkbox"
              value="true"
              defaultChecked={variant.landingPublished}
              className="size-4"
            />
            Live on /o/:slug when the campaign is active or completed
          </label>
        </div>
        {variant.landingSlug ? (
          <div className="md:col-span-2">
            <LandingLinkActions slug={variant.landingSlug} />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <Label htmlFor={`positioning-${variant.id}`}>Positioning</Label>
          <Textarea
            id={`positioning-${variant.id}`}
            name="positioning"
            rows={2}
            maxLength={CAMPAIGN_TEXT_MAX}
            defaultValue={variant.positioning ?? ''}
            className="text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`headline-${variant.id}`}>Headline</Label>
          <Input
            id={`headline-${variant.id}`}
            name="headline"
            maxLength={CAMPAIGN_TEXT_MAX}
            defaultValue={variant.headline ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`cta-${variant.id}`}>CTA label</Label>
          <Input
            id={`cta-${variant.id}`}
            name="ctaLabel"
            maxLength={CAMPAIGN_CTA_MAX}
            defaultValue={variant.ctaLabel ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <Label htmlFor={`body-${variant.id}`}>Body</Label>
          <Textarea
            id={`body-${variant.id}`}
            name="body"
            rows={2}
            maxLength={CAMPAIGN_TEXT_MAX}
            defaultValue={variant.body ?? ''}
            className="text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <Label htmlFor={`crop-${variant.id}`}>Crop / mockup notes</Label>
          <Textarea
            id={`crop-${variant.id}`}
            name="cropMockupNotes"
            rows={2}
            maxLength={CAMPAIGN_TEXT_MAX}
            defaultValue={variant.cropMockupNotes ?? ''}
            className="text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <Label htmlFor={`storefront-${variant.id}`}>Storefront URL</Label>
          <Input
            id={`storefront-${variant.id}`}
            name="storefrontUrl"
            maxLength={CAMPAIGN_STOREFRONT_URL_MAX}
            defaultValue={variant.storefrontUrl ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`v-start-${variant.id}`}>Start date</Label>
          <Input
            id={`v-start-${variant.id}`}
            name="startDate"
            type="date"
            defaultValue={variant.startDate ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`v-end-${variant.id}`}>End date</Label>
          <Input
            id={`v-end-${variant.id}`}
            name="endDate"
            type="date"
            defaultValue={variant.endDate ?? ''}
            className="min-h-11 text-base"
          />
        </div>
        <div className="md:col-span-2">
          <Button type="submit" className="min-h-11">
            Save variant
          </Button>
        </div>
      </Form>

      <div className="flex min-w-0 flex-col gap-2 border-t pt-3">
        <p className="text-sm font-medium">Linked publications</p>
        <p className="text-muted-foreground text-xs leading-5">
          Publication numbers are reference only — the variant metric stays manual.
        </p>
        {variant.publications.length === 0 ? (
          <p className="text-muted-foreground text-sm">No publications linked.</p>
        ) : (
          <ul className="flex min-w-0 list-none flex-col gap-2">
            {variant.publications.map((publication) => (
              <li
                key={publication.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
              >
                <Link
                  to={publicationPath(publication.id)}
                  className="min-w-0 truncate text-sm underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {publication.channel} · {publication.visits} visits · {publication.orders} orders ·{' '}
                  {publication.clicks} clicks
                </Link>
                <Form method="post">
                  <input type="hidden" name="intent" value="unlink-publication" />
                  <input type="hidden" name="variantId" value={variant.id} />
                  <input type="hidden" name="publicationId" value={publication.id} />
                  <Button type="submit" variant="ghost" size="sm" className="min-h-11">
                    Unlink
                  </Button>
                </Form>
              </li>
            ))}
          </ul>
        )}
        {available.length > 0 ? (
          <Form method="post" className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="intent" value="link-publication" />
            <input type="hidden" name="variantId" value={variant.id} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Label htmlFor={`pub-${variant.id}`}>Link a publication</Label>
              <select
                id={`pub-${variant.id}`}
                name="publicationId"
                required
                defaultValue={available[0]?.id ?? ''}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {available.map((publication) => (
                  <option key={publication.id} value={publication.id}>
                    {publication.channel} · {publication.type}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="outline" className="min-h-11">
              Link
            </Button>
          </Form>
        ) : null}
      </div>
    </li>
  );
}

export function CampaignDetailView({
  campaign,
  offers,
  publications,
  result
}: {
  campaign: CampaignDetail;
  offers: OfferSummary[];
  publications: PublicationSummary[];
  result?: CampaignActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={CAMPAIGNS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Campaigns
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{campaign.name}</h1>
          <Badge variant="secondary">{campaignVariantCount(campaign.variantCount)}</Badge>
          <Badge variant="outline">{CAMPAIGN_STATUS_LABELS[campaign.status]}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          Offer{' '}
          <Link
            to={offerPath(campaign.offerId)}
            className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {campaign.offerName}
          </Link>
          . Compare variants on <span className="font-medium">{campaign.metricLabel}</span>. Winner is
          declared by hand — never auto-picked.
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

      <section aria-labelledby="campaign-details-heading" className="flex min-w-0 flex-col gap-3">
        <h2 id="campaign-details-heading" className="text-sm font-medium">
          Campaign details
        </h2>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save" />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="campaign-name">Name</Label>
              <Input
                id="campaign-name"
                name="name"
                required
                maxLength={CAMPAIGN_NAME_MAX}
                defaultValue={campaign.name}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="campaign-offer">Offer</Label>
              <select
                id="campaign-offer"
                name="offerId"
                required
                defaultValue={campaign.offerId}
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
              <Label htmlFor="campaign-metric">Metric label</Label>
              <Input
                id="campaign-metric"
                name="metricLabel"
                required
                maxLength={CAMPAIGN_METRIC_LABEL_MAX}
                defaultValue={campaign.metricLabel}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="campaign-status">Status</Label>
              <select
                id="campaign-status"
                name="status"
                defaultValue={campaign.status}
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                {CAMPAIGN_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {CAMPAIGN_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="campaign-start">Start date</Label>
              <Input
                id="campaign-start"
                name="startDate"
                type="date"
                defaultValue={campaign.startDate ?? ''}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="campaign-end">End date</Label>
              <Input
                id="campaign-end"
                name="endDate"
                type="date"
                defaultValue={campaign.endDate ?? ''}
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="campaign-hypothesis">Hypothesis</Label>
              <Textarea
                id="campaign-hypothesis"
                name="hypothesis"
                required
                rows={3}
                maxLength={CAMPAIGN_HYPOTHESIS_MAX}
                defaultValue={campaign.hypothesis}
                className="text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="campaign-notes">Notes</Label>
              <Textarea
                id="campaign-notes"
                name="notes"
                rows={2}
                maxLength={CAMPAIGN_NOTES_MAX}
                defaultValue={campaign.notes ?? ''}
                className="text-base"
              />
            </div>
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save campaign
            </Button>
          </div>
        </Form>
      </section>

      <section aria-labelledby="winner-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="winner-heading" className="text-sm font-medium">
            Declared winner
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Pick a winner by hand after you review the comparison. The app never auto-selects one.
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="intent" value="set-winner" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Label htmlFor="winner-variant">Winner</Label>
            <select
              id="winner-variant"
              name="variantId"
              defaultValue={campaign.winnerVariantId ?? ''}
              className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
            >
              <option value="">None</option>
              {campaign.variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.angleName}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="min-h-11" disabled={busy}>
            Save winner
          </Button>
        </Form>
      </section>

      <section aria-labelledby="comparison-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="comparison-heading" className="text-sm font-medium">
            Variant comparison
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Variants featuring the same artwork sit together so “same piece, different packaging” is easy to
            scan.
          </p>
        </div>

        {campaign.variants.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            No variants yet. Add an angle below to start comparing.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead className="bg-muted/40 text-muted-foreground text-xs tracking-wide uppercase">
                <tr>
                  <th className="px-3 py-2 font-medium">Artwork</th>
                  <th className="px-3 py-2 font-medium">Angle</th>
                  <th className="px-3 py-2 font-medium">Channel</th>
                  <th className="px-3 py-2 font-medium">{campaign.metricLabel}</th>
                  <th className="px-3 py-2 font-medium">Result</th>
                  <th className="px-3 py-2 font-medium">Pubs</th>
                  <th className="px-3 py-2 font-medium">Slug</th>
                </tr>
              </thead>
              <tbody>
                {campaign.variants.map((variant) => (
                  <tr key={variant.id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <VariantThumb variant={variant} />
                        <span className="text-muted-foreground max-w-40 truncate text-xs">
                          {variant.featuredRollLabel ?? 'No artwork'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {variant.angleName}
                      {campaign.winnerVariantId === variant.id ? (
                        <span className="text-muted-foreground ml-1 text-xs">(winner)</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{variant.channel ?? '—'}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {formatMetricValue(variant.metricValue)}
                    </td>
                    <td className="px-3 py-2">{CAMPAIGN_VARIANT_RESULT_LABELS[variant.result]}</td>
                    <td className="px-3 py-2">
                      {variant.publications.length === 0
                        ? '—'
                        : variant.publications
                            .map(
                              (publication) =>
                                `${publication.channel} (${publication.visits}/${publication.orders}/${publication.clicks})`
                            )
                            .join(', ')}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{variant.landingSlug ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="variants-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="variants-heading" className="text-sm font-medium">
            Variants
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Each variant is a packaging angle: copy, channel, featured artwork, and a hand-entered metric.
          </p>
        </div>

        <ul className="flex min-w-0 list-none flex-col gap-4">
          {campaign.variants.map((variant) => (
            <VariantRow key={variant.id} campaign={campaign} variant={variant} publications={publications} />
          ))}
        </ul>

        <Form
          method="post"
          className="flex min-w-0 flex-col gap-3 rounded-xl border p-4"
          aria-labelledby="new-variant-heading"
        >
          <input type="hidden" name="intent" value="add-variant" />
          <h3 id="new-variant-heading" className="text-sm font-medium">
            Add a variant
          </h3>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="new-angle">Angle name</Label>
              <Input
                id="new-angle"
                name="angleName"
                required
                maxLength={CAMPAIGN_ANGLE_MAX}
                placeholder="calm nursery"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="new-channel">Channel</Label>
              <Input
                id="new-channel"
                name="channel"
                maxLength={CAMPAIGN_CHANNEL_MAX}
                placeholder="Gumroad"
                className="min-h-11 text-base"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="new-featured">Featured artwork</Label>
              <select
                id="new-featured"
                name="featuredRollId"
                defaultValue=""
                className="border-input bg-background min-h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                <option value="">None</option>
                {campaign.offerArtworks.map((artwork) => (
                  <option key={artwork.id} value={artwork.id}>
                    {artwork.recipe} · {artwork.seed}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="new-metric">{campaign.metricLabel}</Label>
              <Input id="new-metric" name="metricValue" inputMode="decimal" className="min-h-11 text-base" />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
              <Label htmlFor="new-headline">Headline</Label>
              <Input
                id="new-headline"
                name="headline"
                maxLength={CAMPAIGN_TEXT_MAX}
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

      <section
        aria-labelledby="delete-campaign-heading"
        className="flex min-w-0 flex-col gap-2 border-t pt-6"
      >
        <h2 id="delete-campaign-heading" className="text-sm font-medium">
          Delete campaign
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the campaign and its variants. The offer, artworks, and publications stay.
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
                  `Delete the “${campaign.name}” campaign? Its offer, artworks, and publications stay.`
                )
              ) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete this campaign
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(campaign.createdAt)}</p>
    </main>
  );
}
