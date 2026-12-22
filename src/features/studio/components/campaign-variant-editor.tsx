import {
  CAMPAIGN_ANGLE_MAX,
  CAMPAIGN_CHANNEL_MAX,
  CAMPAIGN_CTA_MAX,
  CAMPAIGN_LANDING_SLUG_MAX,
  CAMPAIGN_STOREFRONT_URL_MAX,
  CAMPAIGN_TEXT_MAX,
  CAMPAIGN_VARIANT_RESULT_LABELS,
  CAMPAIGN_VARIANT_RESULTS,
  type CampaignDetail,
  type CampaignVariant
} from '@shared/studio/campaigns';
import { absoluteLandingUrl, landingPath } from '@shared/studio/landings';
import { ExternalLink, Link2 } from 'lucide-react';
import { useState } from 'react';
import { Form } from 'react-router';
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

/**
 * Edit form for one campaign variant. Keeps the save-variant intent, field names,
 * defaults, and accessible labels from the campaign detail view.
 */
export function CampaignVariantEditor({
  campaign,
  variant
}: {
  campaign: CampaignDetail;
  variant: CampaignVariant;
}) {
  return (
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
      <div className="flex min-w-0 flex-wrap gap-2 md:col-span-2">
        <Button type="submit" className="min-h-11">
          Save variant
        </Button>
        <Button type="reset" variant="outline" className="min-h-11">
          Cancel
        </Button>
      </div>
    </Form>
  );
}
