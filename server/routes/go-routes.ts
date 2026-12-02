import type { RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import type { Express, Request, Response } from 'express';
import { posthogEnvironment } from '../../shared/posthog/environment.js';
import {
  httpDestinationHost,
  pageviewAttributionFromSearchParams,
  publicationDistinctId,
  STOREFRONT_CLICK_OUT_EVENT,
  studioFunnelSharedProperties,
  utmPropertiesFromAttribution
} from '../../shared/posthog/funnel.js';
import { appendStorefrontTrackingParams } from '../../shared/studio/landings.js';
import { captureServerEvent, distinctIdFromRequestCookie } from '../posthog.js';

/**
 * Public storefront redirect: look up a live publication, capture `storefront_click_out`,
 * increment first-party clicks, append UTM/referral tags, then 302. Mount after `openStore()`
 * and before the GitHub gate.
 */
export function mountGoRoutes(app: Express, store: RecipeStore): void {
  app.get('/go/:publicationId', (request, response) => {
    handleGo(request, response, store);
  });
}

function handleGo(request: Request, response: Response, store: RecipeStore): void {
  const publicationId = String(request.params.publicationId ?? '').trim();
  if (!publicationId) {
    response.status(404).type('text/plain').send('Not found');
    return;
  }

  let publication;
  try {
    publication = store.artwork.getPublication(publicationId);
  } catch (error) {
    if (error instanceof StoreError) {
      response.status(404).type('text/plain').send('Not found');
      return;
    }
    throw error;
  }

  if (publication.status !== 'live') {
    response.status(404).type('text/plain').send('Not found');
    return;
  }

  const url = publication.url?.trim() ?? '';
  const destinationHost = url ? httpDestinationHost(url) : null;
  if (!destinationHost) {
    // Missing URL, or non-http(s) / unparseable — never open-redirect.
    response.status(404).type('text/plain').send('Not found');
    return;
  }

  const inbound = pageviewAttributionFromSearchParams(
    Object.fromEntries(
      Object.entries(request.query).map(([key, value]) => [
        key,
        Array.isArray(value) ? String(value[0] ?? '') : value == null ? undefined : String(value)
      ])
    )
  );
  const distinctId =
    distinctIdFromRequestCookie(request.headers.cookie) ?? publicationDistinctId(publication.id);

  // Fire-and-forget: PostHog hiccups must not block or fail the redirect.
  captureServerEvent({
    distinctId,
    event: STOREFRONT_CLICK_OUT_EVENT,
    properties: {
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
        posthogEnvironment(process.env),
        { referralTagOverride: inbound.referral_tag ?? publication.referralTag }
      ),
      destination_host: destinationHost,
      ...utmPropertiesFromAttribution(inbound)
    }
  });

  try {
    store.artwork.incrementPublicationClicks(publication.id);
  } catch {
    // Click accounting must not block the visitor from reaching the storefront.
  }

  const trackedUrl = appendStorefrontTrackingParams(url, {
    utmSource: inbound.utm_source ?? 'traingles',
    utmCampaign: inbound.utm_campaign,
    utmContent: inbound.utm_content,
    referralTag: publication.referralTag
  });

  response.redirect(302, trackedUrl);
}
