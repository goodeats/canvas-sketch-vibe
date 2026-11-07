import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config as loadEnv } from 'dotenv';
import express, { type RequestHandler } from 'express';
import type { ServerBuild } from 'react-router';
import { createApp } from './app.js';
import { imageGenerationService } from './services/image-generation-service.js';
import { sketchService } from './services/sketch-service.js';

loadEnv();

const isProduction = process.env.NODE_ENV === 'production';
const isDevelopment = process.env.NODE_ENV === 'development';
const port = Number(process.env.PORT ?? (isDevelopment ? 5173 : 3001));
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = path.join(projectRoot, 'build', 'client');
const serverBuildPath = path.join(projectRoot, 'build', 'server', 'index.js');

const expressOwned =
  /^\/(?:api|login|logout|logout-everywhere|auth|healthz|mcp)(?:\/|$)|^\/sketches\/assets(?:\/|$)/;

function skipExpressPaths(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    if (expressOwned.test(request.path)) {
      next();
      return;
    }
    handler(request, response, next);
  };
}

function getLoadContext() {
  return { sketchService, imageGenerationService };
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
    const clientAssets = express.Router();
    clientAssets.use(
      '/assets',
      express.static(path.join(clientDir, 'assets'), { immutable: true, maxAge: '1y' })
    );
    clientAssets.use(express.static(clientDir, { maxAge: '1h', index: false }));
    afterRoutes.push(clientAssets);
    const build = (await import(pathToFileURL(serverBuildPath).href)) as ServerBuild;
    afterRoutes.push(createRequestHandler({ build, getLoadContext }));
  }

  const app = createApp({ beforeAuth, afterRoutes });
  const server = app.listen(port, () => {
    console.log(`Canvas Sketch Vibe listening on http://localhost:${port}`);
  });
  server.on('error', (error) => {
    console.error(error);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const stop = () => {
      app.closeStore();
      server.close(() => process.exit(0));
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
