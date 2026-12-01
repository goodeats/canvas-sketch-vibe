import { formatCreated } from '@features/rolls/components/roll-time';
import {
  CAMPAIGN_HYPOTHESIS_MAX,
  CAMPAIGN_METRIC_LABEL_MAX,
  CAMPAIGN_NAME_MAX,
  CAMPAIGN_NOTES_MAX,
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUSES,
  type CampaignActionResult,
  type CampaignSummary,
  campaignPath,
  campaignVariantCount
} from '@shared/studio/campaigns';
import type { OfferSummary } from '@shared/studio/offers';
import { FlaskConical, Plus, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function CampaignCard({ campaign }: { campaign: CampaignSummary }) {
  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={campaignPath(campaign.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {campaign.name}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {campaignVariantCount(campaign.variantCount)} · {CAMPAIGN_STATUS_LABELS[campaign.status]} ·{' '}
            {campaign.offerName} · metric {campaign.metricLabel} · updated {formatCreated(campaign.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="campaignId" value={campaign.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${campaign.name}`}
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
          </Button>
        </Form>
      </div>
      <p className="text-muted-foreground min-w-0 text-sm leading-6 break-words">{campaign.hypothesis}</p>
    </li>
  );
}

export function CampaignsList({
  campaigns,
  offers,
  result
}: {
  campaigns: CampaignSummary[];
  offers: OfferSummary[];
  result?: CampaignActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Campaigns</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Test offer angles by hand: one campaign, one offer, several creative variants. Type metric values
          and pass/fail yourself — nothing syncs from a storefront.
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
        aria-labelledby="new-campaign-heading"
      >
        <input type="hidden" name="intent" value="create" />
        <div className="flex flex-col gap-1">
          <h2 id="new-campaign-heading" className="text-sm font-medium">
            New campaign
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            A campaign needs a name, hypothesis, offer, and the metric you will compare.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="campaign-name">Name</Label>
            <Input
              id="campaign-name"
              name="name"
              required
              maxLength={CAMPAIGN_NAME_MAX}
              placeholder="Nursery angle test"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="campaign-offer">Offer</Label>
            {offers.length === 0 ? (
              <p className="text-muted-foreground text-sm leading-6">
                No offers yet. Create one in Offers, then start a campaign.
              </p>
            ) : (
              <select
                id="campaign-offer"
                name="offerId"
                required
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
            <Label htmlFor="campaign-metric">Metric label</Label>
            <Input
              id="campaign-metric"
              name="metricLabel"
              required
              maxLength={CAMPAIGN_METRIC_LABEL_MAX}
              placeholder="clicks"
              className="min-h-11 text-base"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="campaign-status">Status</Label>
            <select
              id="campaign-status"
              name="status"
              defaultValue="draft"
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
            <Input id="campaign-start" name="startDate" type="date" className="min-h-11 text-base" />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="campaign-end">End date</Label>
            <Input id="campaign-end" name="endDate" type="date" className="min-h-11 text-base" />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="campaign-hypothesis">Hypothesis</Label>
            <Textarea
              id="campaign-hypothesis"
              name="hypothesis"
              required
              rows={2}
              maxLength={CAMPAIGN_HYPOTHESIS_MAX}
              placeholder="Calm nursery copy will beat bold graphic on clicks."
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
              placeholder="Optional context for later."
              className="text-base"
            />
          </div>
        </div>
        <div>
          <Button type="submit" className="min-h-11" disabled={busy || offers.length === 0}>
            <Plus aria-hidden="true" />
            Create campaign
          </Button>
        </div>
      </Form>

      {campaigns.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <FlaskConical className="size-4" aria-hidden="true" />
            No campaigns yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Create one above with an offer and a metric. Deleting a campaign never deletes offers, rolls, or
            publications.
          </p>
        </div>
      ) : (
        <section aria-labelledby="campaigns-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="campaigns-heading" className="text-sm font-medium">
            All campaigns
          </h2>
          <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
            {campaigns.map((campaign) => (
              <CampaignCard key={campaign.id} campaign={campaign} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground text-xs">
        {campaigns.length} {campaigns.length === 1 ? 'campaign' : 'campaigns'}, A to Z.
      </p>
    </main>
  );
}
