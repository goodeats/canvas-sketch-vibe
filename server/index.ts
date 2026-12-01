import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config as loadEnv } from 'dotenv';
import type { Request, RequestHandler } from 'express';
import type { ServerBuild } from 'react-router';
import type { App } from './app.js';
import { createApp } from './app.js';
import { clientAssets } from './client-static.js';
import { skipExpressPaths } from './express-owned.js';
import { closePostHogLogs, logPostHog } from './instrument.js';
import { createArtworks } from './services/artwork-service.js';
import { createCollections } from './services/collection-service.js';
import { imageGenerationService } from './services/image-generation-service.js';
import { createOffers } from './services/offer-service.js';
import { createRollFeed } from './services/roll-feed-service.js';
import { createSavedDesigns } from './services/saved-design-service.js';
import { createShares } from './services/share-service.js';
import { sketchService } from './services/sketch-service.js';

loadEnv();

const isProduction = process.env.NODE_ENV === 'production';
const isDevelopment = process.env.NODE_ENV === 'development';
const port = Number(process.env.PORT ?? (isDevelopment ? 5173 : 3001));
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = path.join(projectRoot, 'build', 'client');
const serverBuildPath = path.join(projectRoot, 'build', 'server', 'index.js');

let app: App;

function getLoadContext(request: Request) {
  const sessionId = request.session?.sessionId;
  const currentUser = sessionId ? app.store.auth.getValidSession(sessionId)?.user : undefined;

  return {
    currentUser,
    sketchService,
    imageGenerationService,
    rollFeed: createRollFeed(app.store),
    artworks: createArtworks(app.store),
    shares: createShares(app.store),
    collections: createCollections(app.store),
    offers: createOffers(app.store),
    savedDesigns: createSavedDesigns(app.store)
  };
}

async function listen() {
  const beforeAuth: RequestHandler[] = [];
  const afterRoutes: RequestHandler[] = [];
  let closeVite: (() => Promise<void>) | undefined;

  if (isDevelopment) {
    const { createServer } = await import('vite');
    const { createRequestHandler } = await import('@react-router/express');
    const vite = await createServer({
      root: projectRoot,
      server: { middlewareMode: true },
      appType: 'custom'
    });
    closeVite = () => vite.close();
    beforeAuth.push(skipExpressPaths(vite.middlewares as RequestHandler));
    afterRoutes.push(
      createRequestHandler({
        build: () => vite.ssrLoadModule('virtual:react-router/server-build') as Promise<ServerBuild>,
        getLoadContext
      })
    );
  } else if (isProduction) {
    const { createRequestHandler } = await import('@react-router/express');
    afterRoutes.push(clientAssets(clientDir));
    const build = (await import(pathToFileURL(serverBuildPath).href)) as ServerBuild;
    afterRoutes.push(createRequestHandler({ build, getLoadContext }));
  }

  app = createApp({ beforeAuth, afterRoutes });
  const server = app.listen(port, () => {
    console.log(`Canvas Sketch Vibe listening on http://localhost:${port}`);
    logPostHog('info', 'server_listening', { mode: isDevelopment ? 'development' : 'production' });
  });
  server.on('error', (error) => {
    console.error(error);
    logPostHog('error', 'server_listen_failed');
    void closePostHogLogs().finally(() => process.exit(1));
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    logPostHog('info', 'server_shutdown_started');
    const stop = () => {
      app.closeStore();
      void closePostHogLogs().finally(() => server.close(() => process.exit(0)));
    };
    void app.closeMcp().finally(() => {
      if (closeVite) {
        void closeVite().finally(stop);
        return;
      }
      stop();
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

void listen();
