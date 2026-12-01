import { describe, expect, it } from 'vitest';
import {
  computeDashboardMetrics,
  type DashboardPublicationInput,
  formatDashboardMoney,
  formatDashboardPerVisit,
  formatDashboardRate,
  publicationOfferId,
  publicationRollIds
} from './dashboard-metrics.js';

const NOW = Date.parse('2026-12-01T12:00:00.000Z');

function publication(
  overrides: Partial<DashboardPublicationInput> & Pick<DashboardPublicationInput, 'id' | 'channel'>
): DashboardPublicationInput {
  return {
    type: 'sale',
    status: 'live',
    publishedAt: '2026-11-15',
    netCents: 1000,
    visits: 100,
    orders: 2,
    referralTag: null,
    rollId: null,
    offerId: 'offer-a',
    targetOfferId: null,
    subjectLabel: 'Pack A',
    ...overrides
  };
}

describe('computeDashboardMetrics', () => {
  it('returns a clear empty shape when there are no publications', () => {
    expect(
      computeDashboardMetrics({
        publications: [],
        offerNames: {},
        offerRolls: {},
        collections: [],
        nowMs: NOW
      })
    ).toEqual({
      netRevenueLast30DaysCents: null,
      netRevenueAllTimeCents: null,
      paidOrders: 0,
      livePublicationCount: 0,
      publicationConversions: [],
      byOffer: [],
      byCollection: [],
      byReferral: [],
      empty: true
    });
  });

  it('rolls up net revenue, paid orders, live count, and per-publication conversion', () => {
    const metrics = computeDashboardMetrics({
      publications: [
        publication({
          id: 'p1',
          channel: 'gumroad',
          publishedAt: '2026-11-20',
          netCents: 1119,
          visits: 40,
          orders: 1,
          status: 'live'
        }),
        publication({
          id: 'p2',
          channel: 'etsy',
          publishedAt: '2026-01-01',
          netCents: 500,
          visits: 0,
          orders: 0,
          status: 'paused',
          offerId: 'offer-b',
          subjectLabel: 'Pack B'
        }),
        publication({
          id: 'p3',
          channel: 'x-promo',
          type: 'promo',
          publishedAt: '2026-11-25',
          netCents: null,
          visits: 200,
          orders: 4,
          status: 'live',
          offerId: null,
          targetOfferId: 'offer-a',
          referralTag: 'utm_source=x',
          subjectLabel: 'Pack A'
        })
      ],
      offerNames: { 'offer-a': 'Nursery pack', 'offer-b': 'Night set' },
      offerRolls: { 'offer-a': ['roll-1'], 'offer-b': ['roll-2'] },
      collections: [
        { id: 'col-1', name: 'nursery-palette', rollIds: ['roll-1'] },
        { id: 'col-2', name: 'night', rollIds: ['roll-2'] }
      ],
      nowMs: NOW
    });

    expect(metrics.empty).toBe(false);
    expect(metrics.netRevenueAllTimeCents).toBe(1619);
    // p1 (Nov 20) and p3 (Nov 25, null net) are in the window; p2 (Jan) is not.
    expect(metrics.netRevenueLast30DaysCents).toBe(1119);
    expect(metrics.paidOrders).toBe(5);
    expect(metrics.livePublicationCount).toBe(2);

    expect(metrics.publicationConversions).toEqual([
      expect.objectContaining({
        publicationId: 'p2',
        channel: 'etsy',
        visits: 0,
        conversion: null
      }),
      expect.objectContaining({
        publicationId: 'p1',
        channel: 'gumroad',
        conversion: 1 / 40
      }),
      expect.objectContaining({
        publicationId: 'p3',
        channel: 'x-promo',
        conversion: 4 / 200
      })
    ]);

    expect(metrics.byOffer).toEqual([
      {
        offerId: 'offer-b',
        name: 'Night set',
        netCents: 500,
        orders: 0,
        visits: 0,
        ordersPerVisit: null
      },
      {
        offerId: 'offer-a',
        name: 'Nursery pack',
        netCents: 1119,
        orders: 5,
        visits: 240,
        ordersPerVisit: 5 / 240
      }
    ]);

    expect(metrics.byCollection).toEqual([
      {
        collectionId: 'col-2',
        name: 'night',
        netCents: 500,
        orders: 0,
        visits: 0,
        conversion: null
      },
      {
        collectionId: 'col-1',
        name: 'nursery-palette',
        netCents: 1119,
        orders: 5,
        visits: 240,
        conversion: 5 / 240
      }
    ]);

    expect(metrics.byReferral).toEqual([{ tag: 'utm_source=x', orders: 4, publicationCount: 1 }]);
  });

  it('excludes publications without publishedAt from the 30-day window but keeps them all-time', () => {
    const metrics = computeDashboardMetrics({
      publications: [
        publication({
          id: 'p1',
          channel: 'gumroad',
          publishedAt: null,
          netCents: 900,
          visits: 10,
          orders: 1
        })
      ],
      offerNames: { 'offer-a': 'Nursery pack' },
      offerRolls: { 'offer-a': ['roll-1'] },
      collections: [],
      nowMs: NOW
    });
    expect(metrics.netRevenueAllTimeCents).toBe(900);
    expect(metrics.netRevenueLast30DaysCents).toBe(null);
  });

  it('does not invent money when every netCents is null', () => {
    const metrics = computeDashboardMetrics({
      publications: [
        publication({
          id: 'p1',
          channel: 'x',
          netCents: null,
          visits: 5,
          orders: 0,
          referralTag: 'spring'
        })
      ],
      offerNames: { 'offer-a': 'Nursery pack' },
      offerRolls: { 'offer-a': ['roll-1'] },
      collections: [{ id: 'col-1', name: 'nursery-palette', rollIds: ['roll-1'] }],
      nowMs: NOW
    });
    expect(metrics.netRevenueAllTimeCents).toBe(null);
    expect(metrics.netRevenueLast30DaysCents).toBe(null);
    expect(metrics.byOffer[0]?.netCents).toBe(null);
    expect(metrics.byCollection[0]?.netCents).toBe(null);
    expect(metrics.byReferral).toEqual([{ tag: 'spring', orders: 0, publicationCount: 1 }]);
  });

  it('attributes artwork publications to collections via rollId', () => {
    const metrics = computeDashboardMetrics({
      publications: [
        publication({
          id: 'p1',
          channel: 'print-shop',
          offerId: null,
          rollId: 'roll-9',
          netCents: 2500,
          visits: 50,
          orders: 5,
          subjectLabel: 'field · alpha'
        })
      ],
      offerNames: {},
      offerRolls: {},
      collections: [
        { id: 'col-1', name: 'nursery-palette', rollIds: ['roll-9'] },
        { id: 'col-2', name: 'empty', rollIds: [] }
      ],
      nowMs: NOW
    });
    expect(metrics.byOffer).toEqual([]);
    expect(metrics.byCollection).toEqual([
      {
        collectionId: 'col-2',
        name: 'empty',
        netCents: null,
        orders: 0,
        visits: 0,
        conversion: null
      },
      {
        collectionId: 'col-1',
        name: 'nursery-palette',
        netCents: 2500,
        orders: 5,
        visits: 50,
        conversion: 0.1
      }
    ]);
  });
});

describe('publication helpers and formatters', () => {
  it('resolves offer and roll attribution', () => {
    expect(
      publicationOfferId(
        publication({ id: 'p', channel: 'g', offerId: null, type: 'promo', targetOfferId: 'offer-t' })
      )
    ).toBe('offer-t');
    expect(publicationOfferId(publication({ id: 'p', channel: 'g', offerId: null, rollId: 'r1' }))).toBe(
      null
    );
    expect(
      publicationRollIds(publication({ id: 'p', channel: 'g', offerId: 'offer-a' }), {
        'offer-a': ['r1', 'r2']
      })
    ).toEqual(['r1', 'r2']);
  });

  it('formats empty rates without inventing zero percent', () => {
    expect(formatDashboardRate(null)).toBe('No visits yet');
    expect(formatDashboardRate(0.025)).toBe('2.5%');
    expect(formatDashboardRate(0.5)).toBe('50%');
    expect(formatDashboardPerVisit(null)).toBe('No visits yet');
    expect(formatDashboardPerVisit(0.125)).toBe('0.125');
    expect(formatDashboardPerVisit(1 / 40)).toBe('0.025');
    expect(formatDashboardMoney(null)).toBe('—');
    expect(formatDashboardMoney(1119)).toBe('$11.19');
  });
});
