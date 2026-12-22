import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { RequestHandler } from 'express';
import type { ServerBuild } from 'react-router';
import type { App } from '../app.js';
import { createHostServices, withAllowedActionOrigins } from '../load-context.js';
import { ensureReactRouterBuild } from './ensure-react-router-build.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const serverBuildPath = path.join(projectRoot, 'build', 'server', 'index.js');

let buildPromise: Promise<ServerBuild> | undefined;

export async function loadServerBuild(): Promise<ServerBuild> {
  await ensureReactRouterBuild();
  if (!existsSync(serverBuildPath)) {
    throw new Error(`React Router server build missing at ${serverBuildPath}`);
  }
  // Bust Node's ESM cache so a rebuild in this process is visible to later imports.
  const url = `${pathToFileURL(serverBuildPath).href}?t=${Date.now()}`;
  return (await import(url)) as ServerBuild;
}

/** Call after `npm run build` when tests need a fresh server bundle in-process. */
export function resetReactRouterBuildCache() {
  buildPromise = undefined;
}

/** React Router request handler for unit tests that hit auth (and other) UI routes. */
export async function reactRouterAfterRoutes(getApp: () => App): Promise<RequestHandler[]> {
  buildPromise ??= loadServerBuild();
  const build = await buildPromise;
  const { createRequestHandler } = await import('@react-router/express');
  return [
    createRequestHandler({
      build: async () => withAllowedActionOrigins(build, getApp()),
      getLoadContext: (request) => createHostServices(getApp(), request)
    })
  ];
}
