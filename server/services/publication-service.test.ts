import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { openStore, type RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { afterEach, describe, it } from 'vitest';
import { ORDER_LOGGED_EVENT } from '../../shared/posthog/funnel.js';
import { resetServerPostHogForTests, type ServerCaptureInput, setServerCaptureForTests } from '../posthog.js';
import { createPublications } from './publication-service.js';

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

const envKeys = ['POSTHOG_ENVIRONMENT', 'FLY_APP_NAME', 'VITE_PUBLIC_POSTHOG_ENVIRONMENT'] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

let store: RecipeStore | undefined;
let captures: ServerCaptureInput[] = [];

afterEach(() => {
  setServerCaptureForTests(undefined);
  resetServerPostHogForTests();
  captures = [];
  store?.close();
  store = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function seedOffer() {
  store = openStore(':memory:');
  process.env.POSTHOG_ENVIRONMENT = 'development';
  captures = [];
  setServerCaptureForTests((input) => {
    captures.push(input);
  });
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const roll = store.addRoll({
    revisionId: revision.revisionId,
    seed: 'order-seed',
    engineVersion: ENGINE_VERSION,
    itemCount: 4,
    png: Buffer.from('order-seed'),
    pngWidth: revision.recipe.canvas.width
  });
  const offer = store.artwork.createOffer(
    {
      name: 'Order pack',
      description: 'Order logging fixture.',
      format: 'digital',
      license: 'personal',
      sizeSet: ['5x7'],
      complianceStatus: null,
      basePriceCents: 2000,
      currency: 'usd'
    },
    [roll.id]
  );
  return { publications: createPublications(store), offerId: offer.id, rollId: roll.id };
}

function form(offerId: string, orders: number): Record<string, unknown> {
  return {
    type: 'sale',
    channel: 'Etsy',
    url: 'https://etsy.com/listing/1',
    status: 'live',
    publishedAt: '2026-03-15',
    price: '20.00',
    fees: '2.00',
    net: '18.00',
    visits: '0',
    favorites: '0',
    orders: String(orders),
    clicks: '0',
    referralTag: 'spring',
    renewsAt: '',
    notes: '',
    subject: 'offer',
    offerId,
    rollId: '',
    targetOfferId: ''
  };
}

describe('PublicationsApi order_logged (PAT-230)', () => {
  it('captures order_logged on create when orders > 0', () => {
    const { publications, offerId } = seedOffer();
    const created = publications.create(form(offerId, 2));
    assert.equal(captures.length, 1);
    assert.equal(captures[0]?.event, ORDER_LOGGED_EVENT);
    assert.equal(captures[0]?.distinctId, `publication:${created.id}`);
    assert.equal(captures[0]?.properties?.orders_delta, 2);
    assert.equal(captures[0]?.properties?.orders_total, 2);
    assert.equal(captures[0]?.properties?.publication_id, created.id);
    assert.equal(captures[0]?.properties?.offer_id, offerId);
    assert.equal(captures[0]?.properties?.channel, 'Etsy');
    assert.equal(captures[0]?.properties?.referral_tag, 'spring');
    assert.equal(captures[0]?.properties?.environment, 'development');
    assert.equal(captures[0]?.properties?.net_cents, 1800);
    assert.equal(captures[0]?.properties?.price_cents, 2000);
    assert.equal(captures[0]?.properties?.fees_cents, 200);
  });

  it('does not capture on create when orders is 0', () => {
    const { publications, offerId } = seedOffer();
    publications.create(form(offerId, 0));
    assert.equal(captures.length, 0);
  });

  it('captures on update when orders increase', () => {
    const { publications, offerId } = seedOffer();
    const created = publications.create(form(offerId, 1));
    captures = [];
    publications.update(created.id, form(offerId, 4));
    assert.equal(captures.length, 1);
    assert.equal(captures[0]?.properties?.orders_delta, 3);
    assert.equal(captures[0]?.properties?.orders_total, 4);
  });

  it('does not capture when orders are unchanged or decreased', () => {
    const { publications, offerId } = seedOffer();
    const created = publications.create(form(offerId, 3));
    captures = [];
    publications.update(created.id, form(offerId, 3));
    publications.update(created.id, form(offerId, 1));
    assert.equal(captures.length, 0);
  });
});
