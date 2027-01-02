import './instrument.js';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config as loadEnv } from 'dotenv';
import type { RequestHandler } from 'express';
import type { ServerBuild } from 'react-router';
import type { App } from './app.js';
import { createApp } from './app.js';
import { clientAssets } from './client-static.js';
import { skipExpressPaths } from './express-owned.js';
import { closePostHogLogs, logPostHog } from './instrument.js';
import { createHostServices, withAllowedActionOrigins } from './load-context.js';
import { closeServerPostHog } from './posthog.js';

loadEnv();

const isProduction = process.env.NODE_ENV === 'production';
const isDevelopment = process.env.NODE_ENV === 'development';
const port = Number(process.env.PORT ?? (isDevelopment ? 5173 : 3001));
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = path.join(projectRoot, 'build', 'client');
const serverBuildPath = path.join(projectRoot, 'build', 'server', 'index.js');

let app: App;

function getLoadContext(request: Parameters<typeof createHostServices>[1]) {
  return createHostServices(app, request);
}

async function listen() {
  const beforeAuth: RequestHandler[] = [];
  const afterRoutes: RequestHandler[] = [];
  let closeVite: (() => Promise<void>) | undefined;
  // Create the HTTP server first so Vite HMR can share it in middleware mode
  // (avoids a separate websocket on port 24678 that CSP would have to allow).
  const server = http.createServer();

  if (isDevelopment) {
    const { createServer } = await import('vite');
    const { createRequestHandler } = await import('@react-router/express');
    const vite = await createServer({
      root: projectRoot,
      server: {
        middlewareMode: true,
        ws: { server }
      },
      appType: 'custom'
    });
    closeVite = () => vite.close();
    beforeAuth.push(skipExpressPaths(vite.middlewares as RequestHandler));
    afterRoutes.push(
      createRequestHandler({
        build: async () =>
          withAllowedActionOrigins(
            (await vite.ssrLoadModule('virtual:react-router/server-build')) as ServerBuild,
            app
          ),
        getLoadContext
      })
    );
  } else if (isProduction) {
    const { createRequestHandler } = await import('@react-router/express');
    afterRoutes.push(clientAssets(clientDir));
    const build = (await import(pathToFileURL(serverBuildPath).href)) as ServerBuild;
    afterRoutes.push(
      createRequestHandler({
        build: async () => withAllowedActionOrigins(build, app),
        getLoadContext
      })
    );
  }

  app = createApp({ beforeAuth, afterRoutes });
  server.on('request', app);
  server.listen(port, () => {
    console.log(`Canvas Sketch Vibe listening on http://localhost:${port}`);
    logPostHog('info', 'server_listening', { mode: isDevelopment ? 'development' : 'production' });
  });
  server.on('error', (error) => {
    console.error(error);
    logPostHog('error', 'server_listen_failed');
    void closeServerPostHog()
      .catch(() => undefined)
      .finally(() => {
        void closePostHogLogs().finally(() => process.exit(1));
      });
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    logPostHog('info', 'server_shutdown_started');
    const stop = () => {
      app.closeStore();
      void closeServerPostHog()
        .catch(() => undefined)
        .finally(() => {
          void closePostHogLogs().finally(() => server.close(() => process.exit(0)));
        });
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
