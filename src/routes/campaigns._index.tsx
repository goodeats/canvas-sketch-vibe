import { RollsShell } from '@features/rolls/components/rolls-shell';
import { CampaignsList } from '@features/studio/components/campaigns-list';
import {
  type CampaignActionResult,
  type CampaignSummary,
  campaignPath,
  parseCampaignId
} from '@shared/studio/campaigns';
import type { OfferSummary } from '@shared/studio/offers';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useActionData, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const campaigns: CampaignSummary[] = context.campaigns.list();
  const offers: OfferSummary[] = context.offers.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    campaigns,
    offers
  };
}

export async function action({
  request,
  context
}: ActionFunctionArgs): Promise<CampaignActionResult & { href?: string }> {
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'create': {
        const campaign = context.campaigns.create(Object.fromEntries(form));
        return { ok: true, href: campaignPath(campaign.id), message: `“${campaign.name}” created.` };
      }
      case 'delete': {
        context.campaigns.delete(parseCampaignId(form.get('campaignId')));
        return {
          ok: true,
          message: 'Campaign deleted. Its offer, artworks, and posting log entries stay.'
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

export function meta() {
  return pageMeta('Campaigns');
}

export function CampaignsIndexRoute() {
  const { staging, campaigns, offers } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const variants = campaigns.reduce((total, campaign) => total + campaign.variantCount, 0);
  return (
    <RollsShell
      section="campaigns"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio campaigns</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Offer-angle tests. Metric values and winners are typed in by hand — never synced or auto-picked.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Campaigns</dt>
            <dd className="text-right font-mono tabular-nums">{campaigns.length}</dd>
            <dt className="text-muted-foreground">Variants</dt>
            <dd className="text-right font-mono tabular-nums">{variants}</dd>
          </dl>
        </section>
      }
    >
      <CampaignsList campaigns={campaigns} offers={offers} result={result} />
    </RollsShell>
  );
}

export default CampaignsIndexRoute;
