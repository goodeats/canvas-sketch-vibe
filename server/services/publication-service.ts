import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { posthogEnvironment } from '../../shared/posthog/environment.js';
import {
  ORDER_LOGGED_EVENT,
  omitNullishProperties,
  publicationDistinctId,
  studioFunnelSharedProperties
} from '../../shared/posthog/funnel.js';
import { computeDashboardMetrics } from '../../shared/studio/dashboard-metrics.js';
import {
  type PublicationDetail,
  type PublicationSummary,
  type PublicationsApi,
  parsePublicationInput,
  parsePublicationMetric
} from '../../shared/studio/publications.js';
import type { AppStore, PublicationDetailRow, PublicationSummaryRow } from '../persistence/index.js';
import { captureServerEvent } from '../posthog.js';

function toSummary(row: PublicationSummaryRow): PublicationSummary {
  return {
    id: row.id,
    type: row.type,
    channel: row.channel,
    url: row.url,
    status: row.status,
    publishedAt: row.publishedAt,
    priceCents: row.priceCents,
    feesCents: row.feesCents,
    netCents: row.netCents,
    visits: row.visits,
    favorites: row.favorites,
    orders: row.orders,
    clicks: row.clicks,
    referralTag: row.referralTag,
    renewsAt: row.renewsAt,
    notes: row.notes,
    rollId: row.rollId,
    offerId: row.offerId,
    targetOfferId: row.targetOfferId,
    subjectLabel: row.subjectLabel,
    targetOfferLabel: row.targetOfferLabel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toDetail(row: PublicationDetailRow): PublicationDetail {
  return { ...toSummary(row), campaigns: row.campaigns };
}

/** Capture `order_logged` when orders first become > 0 or increase after a successful write. */
function maybeCaptureOrderLogged(publication: PublicationDetail, prevOrders: number): void {
  const ordersTotal = publication.orders;
  if (ordersTotal <= prevOrders) return;
  captureServerEvent({
    distinctId: publicationDistinctId(publication.id),
    event: ORDER_LOGGED_EVENT,
    properties: omitNullishProperties({
      ...studioFunnelSharedProperties(
        {
          id: publication.id,
          type: publication.type,
          channel: publication.channel,
          offerId: publication.offerId,
          targetOfferId: publication.targetOfferId,
          rollId: publication.rollId,
          referralTag: publication.referralTag
        },
        posthogEnvironment(process.env)
      ),
      orders_delta: ordersTotal - prevOrders,
      orders_total: ordersTotal,
      net_cents: publication.netCents,
      price_cents: publication.priceCents,
      fees_cents: publication.feesCents
    })
  });
}

/** Publication CRUD entry points the routes call. Validation happens here, not in the page. */
export function createPublications(store: AppStore): PublicationsApi {
  return {
    list() {
      return store.artwork.listPublications().map(toSummary);
    },

    find(publicationId) {
      try {
        return toDetail(store.artwork.getPublication(publicationId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    create(form) {
      const created = toDetail(store.artwork.createPublication(parsePublicationInput(form)));
      maybeCaptureOrderLogged(created, 0);
      return created;
    },

    update(publicationId, form) {
      let prevOrders = 0;
      try {
        prevOrders = store.artwork.getPublication(publicationId).orders;
      } catch (error) {
        if (!(error instanceof StoreError)) throw error;
      }
      const { clicks, ...input } = parsePublicationInput(form);
      // Older forms have no baseline, so their submitted click count cannot identify a correction.
      const expectedClicks =
        form.clicksAtLoad == null
          ? undefined
          : parsePublicationMetric(form.clicksAtLoad, 'Original click count');
      const correction =
        expectedClicks !== undefined && clicks !== expectedClicks
          ? { expected: expectedClicks, value: clicks }
          : undefined;
      const updated = toDetail(store.artwork.updatePublication(publicationId, input, correction));
      maybeCaptureOrderLogged(updated, prevOrders);
      return updated;
    },

    delete(publicationId) {
      store.artwork.deletePublication(publicationId);
    },

    dashboardMetrics() {
      const source = store.artwork.getDashboardMetricsSource();
      return computeDashboardMetrics({
        publications: source.publications.map((row) => ({
          id: row.id,
          channel: row.channel,
          type: row.type,
          status: row.status,
          publishedAt: row.publishedAt,
          netCents: row.netCents,
          visits: row.visits,
          orders: row.orders,
          referralTag: row.referralTag,
          rollId: row.rollId,
          offerId: row.offerId,
          targetOfferId: row.targetOfferId,
          subjectLabel: row.subjectLabel
        })),
        offerNames: source.offerNames,
        offerRolls: source.offerRolls,
        collections: source.collections
      });
    }
  };
}
