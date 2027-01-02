import { describe, expect, it } from 'vitest';
import {
  formatPublicationDateInput,
  formatPublicationMoney,
  formatPublicationPriceInput,
  PublicationInputError,
  parsePublicationCents,
  parsePublicationDate,
  parsePublicationId,
  parsePublicationInput,
  parsePublicationMetric,
  parsePublicationSubject,
  publicationCardMeta,
  publicationStatusLabel
} from './publications.js';

describe('parsePublicationInput', () => {
  it('parses a sale of an offer with money and metrics', () => {
    expect(
      parsePublicationInput({
        type: 'sale',
        channel: '  Gumroad  ',
        subject: 'offer',
        offerId: 'offer-1',
        url: ' https://gumroad.com/l/pack ',
        status: 'live',
        publishedAt: '2026-03-15',
        price: '12.99',
        fees: '1.80',
        net: '11.19',
        visits: '100',
        favorites: '4',
        orders: '2',
        clicks: '10',
        referralTag: ' utm_source=x ',
        renewsAt: '2027-03-15',
        notes: ' Direct listing. '
      })
    ).toEqual({
      type: 'sale',
      channel: 'Gumroad',
      url: 'https://gumroad.com/l/pack',
      status: 'live',
      publishedAt: '2026-03-15',
      priceCents: 1299,
      feesCents: 180,
      netCents: 1119,
      visits: 100,
      favorites: 4,
      orders: 2,
      clicks: 10,
      referralTag: 'utm_source=x',
      renewsAt: '2027-03-15',
      notes: 'Direct listing.',
      rollId: null,
      offerId: 'offer-1',
      targetOfferId: null
    });
  });

  it('requires a target offer for promo and clears it for sale', () => {
    expect(() =>
      parsePublicationInput({
        type: 'promo',
        channel: 'X',
        subject: 'artwork',
        rollId: 'roll-1'
      })
    ).toThrow(/target offer/);

    expect(
      parsePublicationInput({
        type: 'promo',
        channel: 'X',
        subject: 'artwork',
        rollId: 'roll-1',
        targetOfferId: 'offer-2',
        clicks: '42'
      })
    ).toMatchObject({
      type: 'promo',
      rollId: 'roll-1',
      offerId: null,
      targetOfferId: 'offer-2',
      clicks: 42
    });

    expect(
      parsePublicationInput({
        type: 'sale',
        channel: 'Etsy',
        subject: 'offer',
        offerId: 'offer-1',
        targetOfferId: 'offer-2'
      }).targetOfferId
    ).toBeNull();
  });

  it('defaults status and blank optional fields', () => {
    expect(
      parsePublicationInput({
        channel: 'Print shop',
        subject: 'artwork',
        rollId: 'roll-1'
      })
    ).toEqual({
      type: 'sale',
      channel: 'Print shop',
      url: null,
      status: 'draft',
      publishedAt: null,
      priceCents: null,
      feesCents: null,
      netCents: null,
      visits: 0,
      favorites: 0,
      orders: 0,
      clicks: 0,
      referralTag: null,
      renewsAt: null,
      notes: null,
      rollId: 'roll-1',
      offerId: null,
      targetOfferId: null
    });
  });

  it('requires channel, enums, and exactly one subject', () => {
    expect(() => parsePublicationInput({ subject: 'offer', offerId: 'o1' })).toThrow(/Channel/);
    expect(() =>
      parsePublicationInput({ channel: 'X', type: 'gift', subject: 'offer', offerId: 'o1' })
    ).toThrow(/sale or promo/);
    expect(() =>
      parsePublicationInput({ channel: 'X', status: 'shipping', subject: 'offer', offerId: 'o1' })
    ).toThrow(/status/);
    expect(() => parsePublicationInput({ channel: 'X' })).toThrow(/offer or an artwork/);
    // Both selects may be filled in the form; `subject` picks which id counts.
    expect(
      parsePublicationInput({ channel: 'X', subject: 'offer', offerId: 'o1', rollId: 'r1' })
    ).toMatchObject({ offerId: 'o1', rollId: null });
    expect(() => parsePublicationInput({ channel: 'X', offerId: 'o1', rollId: 'r1' })).toThrow(/not both/);
  });
});

describe('parsePublicationSubject', () => {
  it('picks offer or artwork from subject and ids', () => {
    expect(parsePublicationSubject({ subject: 'offer', offerId: 'o1' })).toEqual({
      rollId: null,
      offerId: 'o1'
    });
    expect(parsePublicationSubject({ subject: 'artwork', rollId: 'r1' })).toEqual({
      rollId: 'r1',
      offerId: null
    });
    expect(() => parsePublicationSubject({ subject: 'offer' })).toThrow(/Choose an offer/);
    expect(() => parsePublicationSubject({ subject: 'artwork' })).toThrow(/Choose an artwork/);
  });
});

describe('money and metric helpers', () => {
  it('parses cents and metrics', () => {
    expect(parsePublicationCents('12.99', 'Price')).toBe(1299);
    expect(parsePublicationCents('', 'Price')).toBeNull();
    expect(() => parsePublicationCents('12.999', 'Fees')).toThrow(PublicationInputError);
    expect(parsePublicationMetric('', 'Visits')).toBe(0);
    expect(parsePublicationMetric('7', 'Orders')).toBe(7);
    expect(() => parsePublicationMetric('-1', 'Clicks')).toThrow(/whole number/);
  });

  it('formats money and dates for inputs', () => {
    expect(formatPublicationPriceInput(1299)).toBe('12.99');
    expect(formatPublicationPriceInput(800)).toBe('8');
    expect(formatPublicationMoney(null)).toBe('—');
    expect(formatPublicationMoney(1299)).toBe('$12.99');
    expect(formatPublicationDateInput('2026-03-15')).toBe('2026-03-15');
    expect(formatPublicationDateInput('2026-03-15T12:00:00.000Z')).toBe('2026-03-15');
    // Test edge cases
    expect(formatPublicationDateInput(null)).toBe('');
    expect(formatPublicationDateInput('not-a-date')).toBe('');
    expect(formatPublicationDateInput('2026-03-15T23:30:00-04:00')).toBe('2026-03-16');
    expect(parsePublicationDate('2026-03-15', 'Published date')).toBe('2026-03-15');
    expect(() => parsePublicationDate('March 15', 'Published date')).toThrow(/date/);
  });
});

describe('labels', () => {
  it('formats status and card meta', () => {
    expect(publicationStatusLabel('paused')).toBe('Paused');
    expect(publicationCardMeta({ channel: 'Etsy', type: 'sale', status: 'live' })).toBe('Etsy · sale · Live');
    expect(parsePublicationId(' pub-1 ')).toBe('pub-1');
    expect(() => parsePublicationId('')).toThrow(/posting log entry/);
  });
});
