import { describe, expect, it } from 'vitest';
import {
  absoluteLandingUrl,
  appendStorefrontTrackingParams,
  isLandingSlug,
  landingImagePath,
  landingPath,
  landingVisibility,
  storefrontHopPath
} from './landings.js';

describe('landing paths and slugs', () => {
  it('builds public paths', () => {
    expect(landingPath('calm-nursery')).toBe('/o/calm-nursery');
    expect(landingImagePath('calm-nursery')).toBe('/o/calm-nursery/image.png');
    expect(isLandingSlug('calm-nursery')).toBe(true);
    expect(isLandingSlug('Calm')).toBe(false);
    expect(isLandingSlug('-bad')).toBe(false);
    expect(isLandingSlug('')).toBe(false);
  });

  it('builds absolute URLs from origin or the production host', () => {
    expect(absoluteLandingUrl('calm-nursery', 'https://staging.traingles.com')).toBe(
      'https://staging.traingles.com/o/calm-nursery'
    );
    expect(absoluteLandingUrl('calm-nursery')).toBe('https://traingles.com/o/calm-nursery');
  });
});

describe('landingVisibility', () => {
  it('shows published landings on active/completed campaigns to everyone', () => {
    expect(
      landingVisibility({
        hasSlug: true,
        landingPublished: true,
        campaignStatus: 'active',
        signedIn: false
      })
    ).toBe('public');
    expect(
      landingVisibility({
        hasSlug: true,
        landingPublished: true,
        campaignStatus: 'completed',
        signedIn: false
      })
    ).toBe('public');
  });

  it('hides drafts and unpublished from signed-out visitors', () => {
    expect(
      landingVisibility({
        hasSlug: true,
        landingPublished: false,
        campaignStatus: 'active',
        signedIn: false
      })
    ).toBe('hidden');
    expect(
      landingVisibility({
        hasSlug: true,
        landingPublished: true,
        campaignStatus: 'draft',
        signedIn: false
      })
    ).toBe('hidden');
  });

  it('lets signed-in owners preview non-live landings', () => {
    expect(
      landingVisibility({
        hasSlug: true,
        landingPublished: false,
        campaignStatus: 'draft',
        signedIn: true
      })
    ).toBe('preview');
  });
});

describe('appendStorefrontTrackingParams', () => {
  it('appends UTM and referral without dropping existing query params', () => {
    expect(
      appendStorefrontTrackingParams('https://gumroad.com/l/pack?secret=abc', {
        utmSource: 'traingles',
        utmCampaign: 'nursery',
        utmContent: 'calm-nursery',
        referralTag: 'spring-ad'
      })
    ).toBe(
      'https://gumroad.com/l/pack?secret=abc&utm_source=traingles&utm_campaign=nursery&utm_content=calm-nursery&ref=spring-ad'
    );
  });

  it('preserves existing UTM keys and parses referral_tag key=value pairs', () => {
    expect(
      appendStorefrontTrackingParams('https://etsy.com/listing/1?utm_source=etsy', {
        utmSource: 'traingles',
        utmCampaign: 'pack',
        referralTag: 'utm_medium=social&ref=hand'
      })
    ).toBe('https://etsy.com/listing/1?utm_source=etsy&utm_campaign=pack&utm_medium=social&ref=hand');
  });

  it('rejects non-http destinations unchanged', () => {
    expect(appendStorefrontTrackingParams('javascript:alert(1)', { utmSource: 'traingles' })).toBe(
      'javascript:alert(1)'
    );
  });
});

describe('storefrontHopPath', () => {
  it('builds /go with standard UTM query params', () => {
    expect(storefrontHopPath('pub_1', { utmCampaign: 'Nursery Pack', utmContent: 'calm-nursery' })).toBe(
      '/go/pub_1?utm_source=traingles&utm_campaign=Nursery+Pack&utm_content=calm-nursery'
    );
  });
});
