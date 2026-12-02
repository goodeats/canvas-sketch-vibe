import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { getPostHogCookieName } from 'posthog-node';
import { afterEach, describe, it } from 'vitest';
import { STOREFRONT_CLICK_OUT_EVENT } from '../../shared/posthog/funnel.js';
import { type App, createApp } from '../app.js';
import {
  captureServerEvent,
  hasServerPostHogClientForTests,
  resetServerPostHogForTests,
  type ServerCaptureInput,
  setServerCaptureForTests
} from '../posthog.js';

const envKeys = [
  'NODE_ENV',
  'ART_DB_PATH',
  'POSTHOG_API_KEY',
  'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN',
  'VITE_PUBLIC_POSTHOG_HOST',
  'VITE_PUBLIC_POSTHOG_ENVIRONMENT',
  'POSTHOG_ENVIRONMENT',
  'FLY_APP_NAME',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'ACCESS_PIN'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

const greenField = join(
  import.meta.dirname,
  '..',
  '..',
  'packages',
  'triangle-core',
  'fixtures',
  'recipes',
  'v1',
  'green-field.json'
);

const TOKEN = 'phc_go_route_test_token';
const githubEnv = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ALLOWED_GITHUB_USER_ID: '3760184',
  SESSION_SECRET: 'test-session-secret',
  APP_ORIGIN: 'http://127.0.0.1'
};

let app: App | undefined;
let server: Server | undefined;
let captures: ServerCaptureInput[] = [];

afterEach(async () => {
  setServerCaptureForTests(undefined);
  resetServerPostHogForTests();
  captures = [];
  seedCounter = 0;
  server?.close();
  server = undefined;
  app?.closeStore();
  if (app) await app.closeMcp();
  app = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

async function serve(env: Partial<Record<(typeof envKeys)[number], string>> = {}): Promise<string> {
  for (const key of envKeys) delete process.env[key];
  const dbPath = join(mkdtempSync(join(tmpdir(), 'go-routes-')), 'art.sqlite');
  Object.assign(process.env, {
    ART_DB_PATH: dbPath,
    POSTHOG_ENVIRONMENT: 'staging',
    ...githubEnv,
    ...env
  });
  captures = [];
  setServerCaptureForTests((input) => {
    captures.push(input);
  });
  const created = createApp();
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

let seedCounter = 0;

function seedLivePublication(options?: {
  status?: 'draft' | 'live' | 'paused' | 'removed';
  url?: string | null;
  referralTag?: string | null;
}): string {
  if (!app) throw new Error('app not ready');
  seedCounter += 1;
  const revision = app.store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const roll = app.store.addRoll({
    revisionId: revision.revisionId,
    seed: `go-seed-${seedCounter}`,
    engineVersion: ENGINE_VERSION,
    itemCount: 4,
    png: Buffer.from(`go-seed-${seedCounter}`),
    pngWidth: revision.recipe.canvas.width
  });
  const offer = app.store.artwork.createOffer(
    {
      name: `Go pack ${seedCounter}`,
      description: 'Storefront redirect fixture.',
      format: 'digital',
      license: 'personal',
      sizeSet: ['5x7'],
      complianceStatus: null,
      basePriceCents: 1299,
      currency: 'usd'
    },
    [roll.id]
  );
  const created = app.store.artwork.createPublication({
    type: 'sale',
    channel: 'Gumroad',
    url: options && 'url' in options ? (options.url ?? null) : 'https://gumroad.com/l/pack?secret=abc',
    status: options?.status ?? 'live',
    publishedAt: '2026-03-15',
    priceCents: 1299,
    feesCents: 180,
    netCents: 1119,
    visits: 0,
    favorites: 0,
    orders: 0,
    clicks: 0,
    referralTag: options && 'referralTag' in options ? (options.referralTag ?? null) : 'utm_source=x',
    renewsAt: null,
    notes: null,
    rollId: null,
    offerId: offer.id,
    targetOfferId: null
  });
  return created.id;
}

describe('GET /go/:publicationId (PAT-230)', () => {
  it('302s to the publication URL and captures storefront_click_out with destination_host', async () => {
    const base = await serve({ VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: TOKEN });
    const publicationId = seedLivePublication();
    const response = await fetch(`${base}/go/${publicationId}?ref=ad-1&utm_source=x&utm_medium=social`, {
      redirect: 'manual',
      headers: {
        cookie: `${getPostHogCookieName(TOKEN)}=${encodeURIComponent(JSON.stringify({ distinct_id: 'visitor-99' }))}`
      }
    });
    assert.equal(response.status, 302);
    // Keeps secret=, adds inbound utm_source, and skips publication referral_tag `utm_source=x`
    // because that key is already present.
    assert.equal(response.headers.get('location'), 'https://gumroad.com/l/pack?secret=abc&utm_source=x');
    assert.equal(captures.length, 1);
    assert.equal(captures[0]?.event, STOREFRONT_CLICK_OUT_EVENT);
    assert.equal(captures[0]?.distinctId, 'visitor-99');
    const offerId = app?.store.artwork.getPublication(publicationId).offerId;
    assert.ok(offerId);
    assert.deepEqual(captures[0]?.properties, {
      environment: 'staging',
      publication_id: publicationId,
      offer_id: offerId,
      channel: 'Gumroad',
      referral_tag: 'ad-1',
      publication_type: 'sale',
      destination_host: 'gumroad.com',
      utm_source: 'x',
      utm_medium: 'social'
    });
    assert.equal(app?.store.artwork.getPublication(publicationId).clicks, 1);
  });

  it('appends standard UTM + plain referral_tag and increments clicks', async () => {
    const base = await serve({ VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: TOKEN });
    const publicationId = seedLivePublication({ referralTag: 'spring-ad' });
    const response = await fetch(
      `${base}/go/${publicationId}?utm_source=traingles&utm_campaign=nursery&utm_content=calm-nursery`,
      { redirect: 'manual' }
    );
    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get('location'),
      'https://gumroad.com/l/pack?secret=abc&utm_source=traingles&utm_campaign=nursery&utm_content=calm-nursery&ref=spring-ad'
    );
    assert.equal(app?.store.artwork.getPublication(publicationId).clicks, 1);
  });

  it('uses publication:<id> when the PostHog cookie is absent', async () => {
    const base = await serve({ VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: TOKEN });
    const publicationId = seedLivePublication();
    const response = await fetch(`${base}/go/${publicationId}`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get('location'),
      'https://gumroad.com/l/pack?secret=abc&utm_source=traingles'
    );
    assert.equal(captures[0]?.distinctId, `publication:${publicationId}`);
  });

  it('returns 404 for missing, non-live, or non-http(s) URLs and does not capture', async () => {
    const base = await serve({ VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: TOKEN });
    const missing = await fetch(`${base}/go/does-not-exist`, { redirect: 'manual' });
    assert.equal(missing.status, 404);

    const draftId = seedLivePublication({ status: 'draft' });
    const draft = await fetch(`${base}/go/${draftId}`, { redirect: 'manual' });
    assert.equal(draft.status, 404);

    const badUrlId = seedLivePublication({ url: 'javascript:alert(1)' });
    const badUrl = await fetch(`${base}/go/${badUrlId}`, { redirect: 'manual' });
    assert.equal(badUrl.status, 404);

    const noUrlId = seedLivePublication({ url: null });
    const noUrl = await fetch(`${base}/go/${noUrlId}`, { redirect: 'manual' });
    assert.equal(noUrl.status, 404);

    assert.equal(captures.length, 0);
  });

  it('302s and does not create a PostHog client when the token is unset', async () => {
    setServerCaptureForTests(undefined);
    resetServerPostHogForTests();
    for (const key of envKeys) delete process.env[key];
    const dbPath = join(mkdtempSync(join(tmpdir(), 'go-noop-')), 'art.sqlite');
    Object.assign(process.env, { ART_DB_PATH: dbPath, ...githubEnv });
    const created = createApp();
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const publicationId = seedLivePublication();
    const response = await fetch(`${base}/go/${publicationId}`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    // Default utm_source wins; publication referral_tag `utm_source=x` is skipped (key present).
    assert.equal(
      response.headers.get('location'),
      'https://gumroad.com/l/pack?secret=abc&utm_source=traingles'
    );
    captureServerEvent({ distinctId: 'x', event: STOREFRONT_CLICK_OUT_EVENT });
    assert.equal(hasServerPostHogClientForTests(), false);
  });
});
