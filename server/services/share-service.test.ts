import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { openAppStore } from '../persistence/index.js';
import { createLandings } from './landing-service.js';
import { createShares } from './share-service.js';

it('renders an existing share at its original revision and keeps private details out of the gallery and PNG', async () => {
  const store = openAppStore(':memory:');
  try {
    const recipe = JSON.parse(
      readFileSync('packages/triangle-core/fixtures/recipes/v1/green-field.json', 'utf8')
    );
    recipe.canvas.width = 400;
    recipe.canvas.height = 500;
    const { revision } = store.saveRecipe(recipe);
    const roll = store.addRoll({
      revisionId: revision.revisionId,
      engineVersion: revision.engineVersion,
      seed: 'hidden-seed',
      itemCount: 1,
      png: Buffer.from('thumbnail'),
      pngWidth: 400
    });
    const { slug } = store.shares.publish(roll.id, false);
    recipe.canvas.width = 500;
    store.saveRecipe(recipe);
    const shares = createShares(store);
    expect(shares.publicShare(slug)).toMatchObject({
      recipe: 'Green Field',
      seed: null,
      recipeJson: null,
      offerSlug: null,
      pngWidth: 1152
    });
    const result = await shares.publicPng(slug);
    if (result.kind !== 'file') throw Error(JSON.stringify(result));
    expect(await sharp(Buffer.from(result.body)).metadata()).toMatchObject({ width: 1152, height: 1440 });
    expect(Buffer.from(result.body).includes(roll.seed)).toBe(false);
    const gallery = createLandings(store);
    expect(gallery.gallery()).toEqual([]);
    const offer = store.artwork.createOffer(
      {
        name: 'Field',
        description: '',
        format: 'digital',
        license: 'personal',
        sizeSet: [],
        complianceStatus: null,
        basePriceCents: null,
        currency: 'usd'
      },
      [roll.id]
    );
    for (const status of ['draft', 'active'] as const) {
      const campaign = store.artwork.createCampaign({
        name: status,
        hypothesis: 'test',
        metricLabel: 'clicks',
        startDate: null,
        endDate: null,
        status,
        notes: null,
        offerId: offer.id
      });
      for (const published of [false, true]) {
        const name = status + (published ? '-published' : '-private');
        store.artwork.createCampaignVariant(campaign.id, {
          angleName: name,
          channel: null,
          positioning: null,
          headline: name,
          body: null,
          ctaLabel: null,
          cropMockupNotes: null,
          featuredRollId: roll.id,
          artworkVariantId: null,
          startDate: null,
          endDate: null,
          metricValue: null,
          result: 'pending',
          landingSlug: name,
          landingPublished: published,
          storefrontUrl: null
        });
      }
    }
    expect(gallery.gallery().map((item) => item.slug)).toEqual(['active-published']);
    expect(shares.publicShare(slug)?.offerSlug).toBe('active-published');
    store.shares.revoke(roll.id);
    expect(await shares.publicPng(slug)).toMatchObject({ status: 404 });
  } finally {
    store.close();
  }
});
