import type { Request } from 'express';
import type { ServerBuild } from 'react-router';
import type { App } from './app.js';
import { createAuthApi } from './auth/create-auth-api.js';
import { authRequestMeta, type CookieSessionBag, signedIn } from './auth/flow.js';
import { createArtworks } from './services/artwork-service.js';
import { downloadBackup } from './services/backup-service.js';
import { createBatches } from './services/batch-service.js';
import { createCampaigns } from './services/campaign-service.js';
import { createCollections } from './services/collection-service.js';
import { imageGenerationService } from './services/image-generation-service.js';
import { createLandings } from './services/landing-service.js';
import { createOffers } from './services/offer-service.js';
import { createPublications } from './services/publication-service.js';
import { createRollFeed } from './services/roll-feed-service.js';
import { createSavedDesigns } from './services/saved-design-service.js';
import { createShares } from './services/share-service.js';
import { sketchAssetService } from './services/sketch-asset-service.js';
import { sketchService } from './services/sketch-service.js';

/**
 * React Router compares action `Origin` to `request.url`. Behind Fly the Host can
 * disagree with the canonical app origin; allow that origin host so origin-guard
 * (not RR) remains the cross-site gate. See `allowedActionOrigins` in react-router.config.
 */
export function withAllowedActionOrigins(build: ServerBuild, app: App): ServerBuild {
  if (!app.authConfig) return build;
  try {
    const host = new URL(app.authConfig.appOrigin).host;
    return { ...build, allowedActionOrigins: [host] };
  } catch {
    return build;
  }
}

/** Services passed to React Router loaders/actions via getLoadContext. */
export function createHostServices(app: App, request: Request) {
  const sessionBag = request.session as CookieSessionBag | undefined;
  const session = app.authConfig ? signedIn(app.store, sessionBag) : undefined;
  const services = {
    downloadBackup: session ? () => downloadBackup(app.store) : undefined,
    currentUser: session
      ? {
          id: session.user.id,
          username: session.user.username,
          name: session.user.name,
          email: session.user.email
        }
      : undefined,
    sketchService,
    sketchAssetService,
    imageGenerationService,
    batches: createBatches(
      app.store,
      Boolean(
        session &&
          app.authConfig &&
          request.get('X-HF-Demo') === 'true' &&
          app.store.auth.findConnection('github', app.authConfig.allowedGitHubUserId)?.userId ===
            session.user.id
      )
    ),
    rollFeed: createRollFeed(app.store),
    artworks: createArtworks(app.store),
    shares: createShares(app.store),
    collections: createCollections(app.store),
    offers: createOffers(app.store),
    publications: createPublications(app.store),
    campaigns: createCampaigns(app.store),
    landings: createLandings(app.store),
    savedDesigns: createSavedDesigns(app.store),
    auth: undefined as ReturnType<typeof createAuthApi> | undefined
  };

  if (app.authConfig) {
    services.auth = createAuthApi({
      store: app.store,
      config: app.authConfig,
      fetchImpl: app.fetchImpl,
      getSession: () => request.session as CookieSessionBag | undefined,
      setSession: (value) => {
        request.session = value;
      },
      meta: () =>
        authRequestMeta({
          method: request.method,
          path: request.path,
          origin: request.get('origin'),
          host: request.get('host'),
          protocol: request.protocol,
          forwardedProto: request.get('x-forwarded-proto'),
          forwardedHost: request.get('x-forwarded-host'),
          flyClientIp: request.get('fly-client-ip'),
          ip: request.ip,
          secure: request.secure,
          cookie: request.headers.cookie
        })
    });
  }

  return services;
}
