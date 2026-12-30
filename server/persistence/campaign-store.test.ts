import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createLandings } from '../services/landing-service.js';
import { openAppStore } from './index.js';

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

function seed(thumbnail?: Buffer) {
  const store = openAppStore(':memory:');
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const add = (seedName: string) =>
    store.addRoll({
      revisionId: revision.revisionId,
      seed: seedName,
      engineVersion: ENGINE_VERSION,
      itemCount: 4,
      png: thumbnail ?? Buffer.from(seedName),
      pngWidth: thumbnail ? 120 : revision.recipe.canvas.width
    });
  const alpha = add('alpha-seed');
  const beta = add('beta-seed');
  const offer = store.artwork.createOffer(
    {
      name: thumbnail ? 'nursery-digital-pack' : 'Nursery pack',
      description: '',
      format: 'digital',
      license: 'personal',
      sizeSet: [],
      complianceStatus: null,
      basePriceCents: null,
      currency: 'usd'
    },
    [alpha.id, beta.id]
  );
  const publication = store.artwork.createPublication({
    type: 'sale',
    channel: 'gumroad',
    url: null,
    status: 'live',
    publishedAt: null,
    priceCents: null,
    feesCents: null,
    netCents: null,
    visits: 10,
    favorites: 0,
    orders: 2,
    clicks: 4,
    referralTag: null,
    renewsAt: null,
    notes: null,
    rollId: null,
    offerId: offer.id,
    targetOfferId: null
  });
  return { store, alpha, beta, offer, publication };
}

const campaignInput = {
  name: 'Nursery angle test',
  hypothesis: 'Calm copy beats bold.',
  metricLabel: 'clicks',
  startDate: '2026-01-01' as string | null,
  endDate: null as string | null,
  status: 'draft' as const,
  notes: null as string | null
};

describe('campaign store', () => {
  it('creates, edits, lists, and deletes a campaign without deleting offer/roll/publication', () => {
    const { store, offer, publication, alpha } = seed();
    try {
      const created = store.artwork.createCampaign({ ...campaignInput, offerId: offer.id });
      expect(created).toMatchObject({
        name: 'Nursery angle test',
        hypothesis: 'Calm copy beats bold.',
        offerId: offer.id,
        offerName: 'Nursery pack',
        metricLabel: 'clicks',
        status: 'draft',
        variantCount: 0,
        winnerVariantId: null
      });
      expect(store.artwork.listCampaigns()).toEqual([
        expect.objectContaining({ id: created.id, variantCount: 0 })
      ]);
      expect(() =>
        store.artwork.createCampaign({ ...campaignInput, offerId: offer.id, name: 'Nursery angle test' })
      ).toThrow(/already exists/);

      const renamed = store.artwork.updateCampaign(created.id, {
        ...campaignInput,
        offerId: offer.id,
        name: 'Nursery A/B',
        status: 'active',
        metricLabel: 'orders'
      });
      expect(renamed).toMatchObject({ name: 'Nursery A/B', status: 'active', metricLabel: 'orders' });

      store.artwork.deleteCampaign(created.id);
      expect(store.artwork.listCampaigns()).toEqual([]);
      expect(store.artwork.getOffer(offer.id).name).toBe('Nursery pack');
      expect(store.getRollPng(alpha.id).png).toEqual(Buffer.from('alpha-seed'));
      expect(store.artwork.getPublication(publication.id).channel).toBe('gumroad');
    } finally {
      store.close();
    }
  });

  it.each(['direct', 'variant-only'])('protects %s campaign artwork during offer edits', (link) => {
    const { store, offer, alpha, beta } = seed();
    try {
      const direct = link === 'direct';
      const variant = store.artwork.addVariant(alpha.id, { pixelWidth: 800, pixelHeight: 600 });
      const campaign = store.artwork.createCampaign({ ...campaignInput, offerId: offer.id });
      const linked = store.artwork.createCampaignVariant(campaign.id, {
        angleName: 'calm',
        channel: null,
        positioning: null,
        headline: null,
        body: null,
        ctaLabel: null,
        cropMockupNotes: null,
        featuredRollId: direct ? alpha.id : null,
        artworkVariantId: direct ? null : variant.id,
        startDate: null,
        endDate: null,
        metricValue: null,
        result: 'pending',
        landingSlug: null,
        landingPublished: false,
        storefrontUrl: null
      });
      const before = store.artwork.getOffer(offer.id);
      expect(() => store.artwork.removeRollFromOffer(offer.id, alpha.id)).toThrow(
        /change.*calm.*Nursery angle test/i
      );
      expect(store.artwork.getOffer(offer.id)).toEqual(before);
      expect(store.artwork.getCampaign(campaign.id)).toEqual(linked);
      const updated = store.artwork.removeRollFromOffer(offer.id, beta.id);
      expect(updated.artworks.map((artwork) => artwork.id)).toEqual([alpha.id]);
    } finally {
      store.close();
    }
  });

  it('requires featured artwork on the campaign offer and keeps landing slugs unique', () => {
    const { store, offer, alpha, beta } = seed();
    try {
      const campaign = store.artwork.createCampaign({ ...campaignInput, offerId: offer.id });
      const loneOffer = store.artwork.createOffer(
        {
          name: 'Other pack',
          description: '',
          format: 'digital',
          license: 'personal',
          sizeSet: [],
          complianceStatus: null,
          basePriceCents: null,
          currency: 'usd'
        },
        [beta.id]
      );
      store.artwork.removeRollFromOffer(offer.id, beta.id);
      expect(() =>
        store.artwork.createCampaignVariant(campaign.id, {
          angleName: 'bad',
          channel: null,
          positioning: null,
          headline: null,
          body: null,
          ctaLabel: null,
          cropMockupNotes: null,
          featuredRollId: beta.id,
          artworkVariantId: null,
          startDate: null,
          endDate: null,
          metricValue: null,
          result: 'pending',
          landingSlug: null,
          landingPublished: false,
          storefrontUrl: null
        })
      ).toThrow(/belong to the campaign offer/);
      expect(loneOffer.artworkCount).toBe(1);

      const first = store.artwork.createCampaignVariant(campaign.id, {
        angleName: 'calm',
        channel: 'Gumroad',
        positioning: null,
        headline: 'Soft nursery',
        body: null,
        ctaLabel: null,
        cropMockupNotes: null,
        featuredRollId: alpha.id,
        artworkVariantId: null,
        startDate: null,
        endDate: null,
        metricValue: 12,
        result: 'pass',
        landingSlug: 'calm-nursery',
        landingPublished: false,
        storefrontUrl: null
      });
      expect(store.artwork.getLandingBySlug('missing-slug')).toBeNull();
      expect(store.artwork.getLandingBySlug(' CALM-NURSERY ')).toMatchObject({
        landingSlug: 'calm-nursery',
        landingPublished: false
      });
      expect(first.variants[0]).toMatchObject({
        angleName: 'calm',
        featuredRollId: alpha.id,
        landingSlug: 'calm-nursery',
        metricValue: 12,
        result: 'pass'
      });

      expect(() =>
        store.artwork.createCampaignVariant(campaign.id, {
          angleName: 'bold',
          channel: null,
          positioning: null,
          headline: null,
          body: null,
          ctaLabel: null,
          cropMockupNotes: null,
          featuredRollId: alpha.id,
          artworkVariantId: null,
          startDate: null,
          endDate: null,
          metricValue: null,
          result: 'pending',
          landingSlug: 'calm-nursery',
          landingPublished: false,
          storefrontUrl: null
        })
      ).toThrow(/landing slug/);

      const withSecond = store.artwork.createCampaignVariant(campaign.id, {
        angleName: 'bold',
        channel: 'Etsy',
        positioning: null,
        headline: null,
        body: null,
        ctaLabel: null,
        cropMockupNotes: null,
        featuredRollId: alpha.id,
        artworkVariantId: null,
        startDate: null,
        endDate: null,
        metricValue: 3,
        result: 'fail',
        landingSlug: 'bold-graphic',
        landingPublished: false,
        storefrontUrl: null
      });
      // Same featured artwork sits together in comparison order.
      expect(withSecond.variants.map((variant) => variant.angleName)).toEqual(['bold', 'calm']);
      expect(withSecond.variants.every((variant) => variant.featuredRollId === alpha.id)).toBe(true);
    } finally {
      store.close();
    }
  });

  it('links publications, declares a winner, and clears winner on variant delete', () => {
    const { store, offer, publication, alpha } = seed();
    try {
      const campaign = store.artwork.createCampaign({ ...campaignInput, offerId: offer.id });
      const withVariant = store.artwork.createCampaignVariant(campaign.id, {
        angleName: 'calm',
        channel: null,
        positioning: null,
        headline: null,
        body: null,
        ctaLabel: null,
        cropMockupNotes: null,
        featuredRollId: alpha.id,
        artworkVariantId: null,
        startDate: null,
        endDate: null,
        metricValue: null,
        result: 'pending',
        landingSlug: null,
        landingPublished: false,
        storefrontUrl: null
      });
      const variantId = withVariant.variants[0]?.id;
      expect(variantId).toBeTruthy();

      const linked = store.artwork.linkCampaignPublication(campaign.id, variantId!, publication.id);
      expect(linked.variants[0]?.publications).toEqual([
        expect.objectContaining({ id: publication.id, channel: 'gumroad', visits: 10, orders: 2, clicks: 4 })
      ]);
      expect(store.artwork.getPublication(publication.id).campaigns).toEqual([
        expect.objectContaining({ campaignId: campaign.id, variantId, angleName: 'calm' })
      ]);
      expect(store.artwork.getArtwork(alpha.id).campaigns).toEqual([
        expect.objectContaining({ campaignId: campaign.id, angleName: 'calm' })
      ]);
      expect(store.artwork.getOffer(offer.id).campaigns.map((row) => row.id)).toEqual([campaign.id]);

      const won = store.artwork.setCampaignWinner(campaign.id, variantId!);
      expect(won.winnerVariantId).toBe(variantId);

      store.artwork.deleteCampaignVariant(campaign.id, variantId!);
      expect(store.artwork.getCampaign(campaign.id).winnerVariantId).toBeNull();
      expect(store.artwork.getPublication(publication.id).campaigns).toEqual([]);
      expect(store.artwork.getPublication(publication.id).channel).toBe('gumroad');
    } finally {
      store.close();
    }
  });

  it('reports missing campaigns and variants', () => {
    const { store, offer } = seed();
    try {
      expect(() => store.artwork.getCampaign('missing')).toThrow(/no campaign/);
      expect(() => store.artwork.deleteCampaign('missing')).toThrow(/no campaign/);
      expect(() => store.artwork.updateCampaign('missing', { ...campaignInput, offerId: offer.id })).toThrow(
        /no campaign/
      );
      const campaign = store.artwork.createCampaign({
        ...campaignInput,
        name: 'Lone',
        offerId: offer.id
      });
      expect(() => store.artwork.deleteCampaignVariant(campaign.id, 'missing')).toThrow(/has no variant/);
      expect(() => store.artwork.setCampaignWinner(campaign.id, 'missing')).toThrow(/has no variant/);
    } finally {
      store.close();
    }
  });
});

it('renders offer members from recipes, gates drafts and falls back to the storefront', async () => {
  const { store, offer, alpha, beta } = seed(
    await sharp({ create: { width: 120, height: 120, channels: 3, background: 'white' } })
      .png()
      .toBuffer()
  );
  try {
    const campaign = store.artwork.createCampaign({ ...campaignInput, status: 'active', offerId: offer.id });
    const service = createLandings(store);
    const storefrontUrl = 'https://example.org/print';
    for (const live of [true, false]) {
      const slug = live ? 'prints' : 'preview';
      store.artwork.createCampaignVariant(campaign.id, {
        angleName: slug,
        channel: null,
        positioning: null,
        headline: null,
        body: null,
        ctaLabel: null,
        cropMockupNotes: null,
        featuredRollId: beta.id,
        artworkVariantId: null,
        startDate: null,
        endDate: null,
        metricValue: null,
        result: 'pending',
        landingSlug: slug,
        landingPublished: live,
        storefrontUrl
      });
    }
    const visitor = { signedIn: false };
    const page = service.publicLanding('prints', visitor);
    expect(page).toMatchObject({ headline: 'Artwork collection', ctaHref: storefrontUrl });
    expect(page?.artworks.map((a) => a.imagePath)).toEqual([
      '/o/prints/image.png',
      '/o/prints/image.png?artwork=' + alpha.id
    ]);
    for (const social of [false, true]) {
      const result = await service.publicPng('prints', { ...visitor, social });
      if (result.kind !== 'file' || typeof result.body === 'string') throw new Error(JSON.stringify(result));
      expect(result.filename).not.toContain('nursery');
      expect(await sharp(result.body).metadata()).toMatchObject(
        social ? { width: 1200, height: 630 } : { width: 1440, height: 1440 }
      );
      expect((await sharp(result.body).stats()).channels[0]?.min).toBeLessThan(255);
    }
    for (const slug of ['unknown', 'preview'])
      expect(await service.publicPng(slug, { ...visitor, artwork: alpha.id })).toMatchObject({ status: 404 });
    expect(await service.publicPng('preview', { signedIn: true, artwork: alpha.id })).toMatchObject({
      kind: 'file'
    });
    store.artwork.removeRollFromOffer(offer.id, alpha.id);
    expect(service.publicLanding('prints', visitor)?.artworks).toHaveLength(1);
    expect(await service.publicPng('prints', { ...visitor, artwork: alpha.id })).toMatchObject({
      status: 404
    });
  } finally {
    store.close();
  }
});
