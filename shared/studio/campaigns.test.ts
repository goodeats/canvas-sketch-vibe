import { describe, expect, it } from 'vitest';
import {
  formatMetricValue,
  normalizeLandingSlug,
  parseCampaignInput,
  parseCampaignVariantInput,
  parseOptionalDate,
  parseOptionalMetricValue
} from './campaigns.js';

describe('campaign parsers', () => {
  it('requires name, hypothesis, offer, and metric label', () => {
    expect(() => parseCampaignInput({})).toThrow(/Name is required/);
    expect(() => parseCampaignInput({ name: 'Test' })).toThrow(/Hypothesis is required/);
    expect(() => parseCampaignInput({ name: 'Test', hypothesis: 'Why' })).toThrow(/Choose an offer/);
    expect(() => parseCampaignInput({ name: 'Test', hypothesis: 'Why', offerId: 'offer-1' })).toThrow(
      /Metric label is required/
    );
    expect(
      parseCampaignInput({
        name: '  Nursery  ',
        hypothesis: ' Calm wins ',
        offerId: 'offer-1',
        metricLabel: ' clicks ',
        status: 'active',
        notes: ''
      })
    ).toEqual({
      name: 'Nursery',
      hypothesis: 'Calm wins',
      offerId: 'offer-1',
      metricLabel: 'clicks',
      startDate: null,
      endDate: null,
      status: 'active',
      notes: null
    });
  });

  it('normalizes landing slugs and parses metric values', () => {
    expect(normalizeLandingSlug('  Calm Nursery!! ')).toBe('calm-nursery');
    expect(normalizeLandingSlug('')).toBeNull();
    expect(() => normalizeLandingSlug('!!!')).toThrow(/letter or number/);
    expect(parseOptionalMetricValue('12.5')).toBe(12.5);
    expect(parseOptionalMetricValue('')).toBeNull();
    expect(() => parseOptionalMetricValue('abc')).toThrow(/number/);
    expect(parseOptionalDate('2026-01-15', 'Start date')).toBe('2026-01-15');
    expect(() => parseOptionalDate('01-15-2026', 'Start date')).toThrow(/date like/);
  });

  it('formats metric values', () => {
    expect(formatMetricValue(null)).toBe('—');
    expect(formatMetricValue(0)).toBe('0');
    expect(formatMetricValue(1.25)).toBe('1.25');
  });

  it('parses variant forms with defaults', () => {
    expect(
      parseCampaignVariantInput({
        angleName: ' calm nursery ',
        landingSlug: 'Calm Nursery',
        landingPublished: 'on',
        metricValue: '8',
        result: 'pass'
      })
    ).toEqual({
      angleName: 'calm nursery',
      channel: null,
      positioning: null,
      headline: null,
      body: null,
      ctaLabel: null,
      cropMockupNotes: null,
      featuredRollId: null,
      artworkVariantId: null,
      startDate: null,
      endDate: null,
      metricValue: 8,
      result: 'pass',
      landingSlug: 'calm-nursery',
      landingPublished: true,
      storefrontUrl: null
    });
    expect(() => parseCampaignVariantInput({})).toThrow(/Angle name is required/);
  });
});
