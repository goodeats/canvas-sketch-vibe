import { RollsShell } from '@features/rolls/components/rolls-shell';
import { CampaignDetailView } from '@features/studio/components/campaign-detail-view';
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGNS_PATH,
  type CampaignActionResult,
  type CampaignDetail,
  parsePublicationLinkId,
  parseVariantId,
  parseWinnerVariantId
} from '@shared/studio/campaigns';
import type { OfferSummary } from '@shared/studio/offers';
import type { PublicationSummary } from '@shared/studio/publications';
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData
} from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const campaignId = params.campaignId;
  const campaign: CampaignDetail | null = campaignId ? context.campaigns.find(campaignId) : null;
  if (!campaign) throw data({ message: 'That campaign does not exist.' }, { status: 404 });
  const offers: OfferSummary[] = context.offers.list();
  const publications: PublicationSummary[] = context.publications.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    campaign,
    offers,
    publications
  };
}

export async function action({
  request,
  params,
  context
}: ActionFunctionArgs): Promise<CampaignActionResult | Response> {
  const campaignId = params.campaignId;
  if (!campaignId) throw data({ message: 'That campaign does not exist.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'save': {
        const campaign = context.campaigns.update(campaignId, Object.fromEntries(form));
        return { ok: true, message: `“${campaign.name}” saved.` };
      }
      case 'delete':
        context.campaigns.delete(campaignId);
        return redirect(CAMPAIGNS_PATH);
      case 'add-variant': {
        const campaign = context.campaigns.createVariant(campaignId, Object.fromEntries(form));
        return { ok: true, message: `Variant added to “${campaign.name}”.` };
      }
      case 'save-variant': {
        const variantId = parseVariantId(form.get('variantId'));
        context.campaigns.updateVariant(campaignId, variantId, Object.fromEntries(form));
        return { ok: true, message: 'Variant saved.' };
      }
      case 'delete-variant': {
        const variantId = parseVariantId(form.get('variantId'));
        context.campaigns.deleteVariant(campaignId, variantId);
        return { ok: true, message: 'Variant deleted.' };
      }
      case 'link-publication': {
        const variantId = parseVariantId(form.get('variantId'));
        const publicationId = parsePublicationLinkId(form.get('publicationId'));
        context.campaigns.linkPublication(campaignId, variantId, publicationId);
        return { ok: true, message: 'Publication linked.' };
      }
      case 'unlink-publication': {
        const variantId = parseVariantId(form.get('variantId'));
        const publicationId = parsePublicationLinkId(form.get('publicationId'));
        context.campaigns.unlinkPublication(campaignId, variantId, publicationId);
        return { ok: true, message: 'Publication unlinked.' };
      }
      case 'set-winner': {
        const variantId = parseWinnerVariantId(form.get('variantId'));
        context.campaigns.setWinner(campaignId, variantId);
        return {
          ok: true,
          message: variantId ? 'Winner declared.' : 'Winner cleared.'
        };
      }
      default:
        return { ok: false, message: 'Unknown action.' };
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error && error.message ? error.message : 'Could not save that change.'
    };
  }
}

export const meta: MetaFunction<typeof loader> = ({ data: loaderData }) =>
  pageMeta(loaderData?.campaign.name ?? 'Campaign');

export function CampaignDetailRoute() {
  const { staging, campaign, offers, publications } = useLoaderData<typeof loader>();
  const result = useActionData<CampaignActionResult>();
  return (
    <RollsShell
      section="campaigns"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Campaign details</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Status, dates, offer, and variant counts for this test. The comparison lives in the main column.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            {CAMPAIGN_STATUS_LABELS[campaign.status]} · {campaign.variantCount}{' '}
            {campaign.variantCount === 1 ? 'variant' : 'variants'} · metric {campaign.metricLabel}
          </p>
        </section>
      }
    >
      <CampaignDetailView campaign={campaign} offers={offers} publications={publications} result={result} />
    </RollsShell>
  );
}

export function CampaignDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That campaign does not exist."
            body="It may have been deleted, or the link is wrong."
            backHref={CAMPAIGNS_PATH}
            backLabel="Back to Campaigns"
          />
        )
      }}
    />
  );
}

export { CampaignDetailErrorBoundary as ErrorBoundary };
export default CampaignDetailRoute;
