import type { Request } from 'express';
import type { ServerBuild } from 'react-router';
import type { App } from './app.js';
import { createAuthApi } from './auth/create-auth-api.js';
import { authRequestMeta, type CookieSessionBag, signedIn } from './auth/flow.js';
import { isOwnerUser, isStagingTestUser } from './auth/staging-test-login.js';
import type { AppStore } from './persistence/index.js';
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
import { templateService } from './services/template-service.js';

/** Owner uses the main art DB; staging test user gets an isolated sibling file (PAT-440). */
function artStoreForSession(app: App, session: ReturnType<typeof signedIn>): AppStore {
  if (!session || !app.authConfig || !app.stagingTestStore) return app.store;
  if (isOwnerUser(app.store, app.authConfig, session.userId)) return app.store;
  if (isStagingTestUser(app.store, session.userId)) return app.stagingTestStore;
  return app.store;
}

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
  const artStore = artStoreForSession(app, session);
  const ownerDemo =
    Boolean(session && app.authConfig && isOwnerUser(app.store, app.authConfig, session.userId)) &&
    request.get('X-HF-Demo') === 'true';
  const services = {
    downloadBackup: session ? () => downloadBackup(artStore) : undefined,
    currentUser: session
      ? {
          id: session.user.id,
          username: session.user.username,
          name: session.user.name,
          email: session.user.email
        }
      : undefined,
    sketchService,
    templateService,
    sketchAssetService,
    imageGenerationService,
    batches: createBatches(artStore, ownerDemo),
    rollFeed: createRollFeed(artStore),
    artworks: createArtworks(artStore),
    shares: createShares(artStore),
    collections: createCollections(artStore),
    offers: createOffers(artStore),
    publications: createPublications(artStore),
    campaigns: createCampaigns(artStore),
    landings: createLandings(artStore),
    savedDesigns: createSavedDesigns(artStore),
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
