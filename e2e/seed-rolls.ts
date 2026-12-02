import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { generate, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { openStore } from '@canvas-sketch-vibe/triangle-core/store';
import Database from 'better-sqlite3';

const rollsDbPath = join(tmpdir(), 'canvas-sketch-vibe-playwright', 'art.sqlite');

function recipe(name: string, width: number, height: number) {
  return {
    schemaVersion: 1,
    name,
    canvas: { width, height, background: '#1b4332' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 1 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#e9c46a', '#e76f51'],
          fill: { basis: 'palette-random' }
        }
      }
    ]
  };
}

export default function seedRolls() {
  rmSync(rollsDbPath, { force: true });
  mkdirSync(dirname(rollsDbPath), { recursive: true });
  const store = openStore(rollsDbPath);
  const field = store.saveRecipe(recipe('field-notes', 120, 80)).revision;
  const night = store.saveRecipe(recipe('night-grid', 64, 64)).revision;
  const pngFor = (revision: typeof field) => {
    const scene = generate(revision.recipe, 'seed');
    return renderPng(renderSvg(scene));
  };
  const fieldPng = pngFor(field);
  const nightPng = pngFor(night);
  const add = (
    revision: typeof field,
    seedName: string,
    png: Buffer,
    width: number
  ) =>
    store.addRoll({
      revisionId: revision.revisionId,
      seed: seedName,
      engineVersion: revision.engineVersion,
      itemCount: 1,
      png,
      pngWidth: width
    });
  const alpha = add(field, 'alpha-seed', fieldPng, 120);
  const beta = add(field, 'beta-seed', fieldPng, 120);
  const gamma = add(night, 'gamma-seed', nightPng, 64);
  const delta = add(night, 'delta-seed', nightPng, 64);
  const epsilon = add(field, 'epsilon-seed', fieldPng, 120);
  const nursery = store.artwork.createCollection({
    name: 'nursery-palette',
    description: 'Soft prints for a nursery wall.',
    tags: ['nursery', 'botanical'],
    keywords: ['neutral printable', 'woodland animal print']
  });
  store.artwork.addRollToCollection(nursery.id, alpha.id);
  store.artwork.addRollToCollection(nursery.id, beta.id);
  const nurseryOffer = store.artwork.createOffer(
    {
      name: 'nursery-digital-pack',
      description: 'Print-at-home nursery set.',
      format: 'digital',
      license: 'personal',
      sizeSet: ['5x7', '8x10'],
      complianceStatus: null,
      basePriceCents: 1299,
      currency: 'usd'
    },
    [alpha.id, beta.id]
  );
  store.artwork.createPublication({
    type: 'sale',
    channel: 'gumroad-nursery',
    url: 'https://gumroad.com/l/nursery',
    status: 'live',
    publishedAt: '2026-03-01',
    priceCents: 1299,
    feesCents: 180,
    netCents: 1119,
    visits: 40,
    favorites: 3,
    orders: 1,
    clicks: 8,
    referralTag: 'utm_campaign=nursery',
    renewsAt: '2027-03-01',
    notes: 'Seeded Gumroad listing.',
    rollId: null,
    offerId: nurseryOffer.id,
    targetOfferId: null
  });
  const nurseryPromo = store.artwork.createPublication({
    type: 'promo',
    channel: 'x-nursery-promo',
    url: 'https://x.com/example/status/1',
    status: 'live',
    publishedAt: '2026-11-20',
    priceCents: null,
    feesCents: null,
    netCents: null,
    visits: 0,
    favorites: 0,
    orders: 0,
    clicks: 12,
    referralTag: 'utm_source=x',
    renewsAt: null,
    notes: 'Seeded promo with a referral tag and zero visits.',
    rollId: alpha.id,
    offerId: null,
    targetOfferId: nurseryOffer.id
  });
  const nurseryCampaign = store.artwork.createCampaign({
    name: 'nursery-angle-test',
    hypothesis: 'Calm nursery copy will beat bold graphic on clicks.',
    offerId: nurseryOffer.id,
    metricLabel: 'clicks',
    startDate: '2026-03-01',
    endDate: null,
    status: 'active',
    notes: 'Seeded campaign for Studio e2e.'
  });
  const calmVariant = store.artwork.createCampaignVariant(nurseryCampaign.id, {
    angleName: 'calm nursery',
    channel: 'Gumroad',
    positioning: 'Soft, quiet wall art.',
    headline: 'Calm corners',
    body: null,
    ctaLabel: 'Shop the print',
    cropMockupNotes: null,
    featuredRollId: alpha.id,
    artworkVariantId: null,
    startDate: null,
    endDate: null,
    metricValue: 8,
    result: 'pending',
    landingSlug: 'calm-nursery',
    landingPublished: true,
    storefrontUrl: null
  });
  const calmVariantId = calmVariant.variants[0]?.id;
  if (calmVariantId) {
    // Promo is live for CTA hop; sale listing stays on the offer for Studio metrics.
    store.artwork.linkCampaignPublication(nurseryCampaign.id, calmVariantId, nurseryPromo.id);
  }
  let parentId: string | undefined;
  const threadRolls: { id: string; seed: string }[] = [];
  for (const seedName of ['thread-0', 'thread-1', 'thread-2', 'thread-3', 'thread-4', 'thread-5']) {
    const roll = store.addRoll({
      revisionId: field.revisionId,
      seed: seedName,
      engineVersion: field.engineVersion,
      itemCount: 1,
      png: fieldPng,
      pngWidth: 120,
      parentRollId: parentId
    });
    threadRolls.push({ id: roll.id, seed: seedName });
    parentId = roll.id;
  }
  const threadSide = store.addRoll({
    revisionId: field.revisionId,
    seed: 'thread-side',
    engineVersion: field.engineVersion,
    itemCount: 1,
    png: fieldPng,
    pngWidth: 120,
    parentRollId: threadRolls[1]?.id
  });
  store.setStarred(beta.id, true);
  store.setStarred(delta.id, true);
  store.savedDesigns.savePalette({
    name: 'seeded-dusk',
    colors: ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51']
  });
  store.close();

  const sqlite = new Database(rollsDbPath);
  const stamp = sqlite.prepare('UPDATE rolls SET created_at = ?, engine_version = ? WHERE id = ?');
  stamp.run('2026-11-01T00:00:00.000Z', field.engineVersion, alpha.id);
  stamp.run('2026-11-02T00:00:00.000Z', field.engineVersion, beta.id);
  stamp.run('2026-11-03T00:00:00.000Z', '1.0.0', gamma.id);
  stamp.run('2026-11-04T00:00:00.000Z', '9.9.9', delta.id);
  stamp.run('2026-11-05T00:00:00.000Z', field.engineVersion, epsilon.id);
  const threadStamp = sqlite.prepare('UPDATE rolls SET created_at = ? WHERE id = ?');
  threadRolls.forEach((roll, index) => {
    threadStamp.run(`2026-10-0${index + 1}T00:00:00.000Z`, roll.id);
  });
  threadStamp.run('2026-10-03T12:00:00.000Z', threadSide.id);
  sqlite.close();
}

seedRolls();
