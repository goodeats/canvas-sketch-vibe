import { describe, expect, it } from 'vitest';
import {
  formatOfferPrice,
  formatOfferPriceInput,
  OFFER_SIZE_SET_MAX,
  OfferInputError,
  offerArtworkCount,
  offerComplianceLabel,
  offerSizeSetText,
  parseBasePriceCents,
  parseComplianceStatus,
  parseOfferId,
  parseOfferInput,
  parseOfferRollId,
  parseOfferSizeSet
} from './offers.js';

describe('parseOfferInput', () => {
  it('trims fields and turns size text into a list', () => {
    expect(
      parseOfferInput({
        name: '  Nursery pack  ',
        description: '  Print-at-home set.  ',
        format: 'digital',
        license: 'personal',
        sizeSet: '5x7, 8x10\n11x14, 5x7',
        complianceStatus: '',
        basePrice: '12.99'
      })
    ).toEqual({
      name: 'Nursery pack',
      description: 'Print-at-home set.',
      format: 'digital',
      license: 'personal',
      sizeSet: ['5x7', '8x10', '11x14'],
      complianceStatus: null,
      basePriceCents: 1299,
      currency: 'usd'
    });
  });

  it('defaults format, license, and blank optional fields', () => {
    expect(parseOfferInput({ name: 'Quiet pack' })).toEqual({
      name: 'Quiet pack',
      description: '',
      format: 'digital',
      license: 'personal',
      sizeSet: [],
      complianceStatus: null,
      basePriceCents: null,
      currency: 'usd'
    });
  });

  it('requires a name and valid enums', () => {
    expect(() => parseOfferInput({ name: '   ' })).toThrow(OfferInputError);
    expect(() => parseOfferInput({})).toThrow(/Name is required/);
    expect(() => parseOfferInput({ name: 'Pack', format: 'poster' })).toThrow(OfferInputError);
    expect(() => parseOfferInput({ name: 'Pack', license: 'edu' })).toThrow(OfferInputError);
  });

  it('parses compliance status and rejects unknown values', () => {
    expect(parseComplianceStatus('pending_review')).toBe('pending_review');
    expect(parseComplianceStatus('')).toBeNull();
    expect(() => parseComplianceStatus('done')).toThrow(/compliance status/);
  });
});

describe('price helpers', () => {
  it('parses dollar amounts into integer cents', () => {
    expect(parseBasePriceCents('12')).toBe(1200);
    expect(parseBasePriceCents('12.5')).toBe(1250);
    expect(parseBasePriceCents('12.99')).toBe(1299);
    expect(parseBasePriceCents('')).toBeNull();
    expect(() => parseBasePriceCents('12.999')).toThrow(/dollar amount/);
    expect(() => parseBasePriceCents('-1')).toThrow(/dollar amount/);
    expect(() => parseBasePriceCents('abc')).toThrow(/dollar amount/);
  });

  it('formats cents for inputs and display', () => {
    expect(formatOfferPriceInput(null)).toBe('');
    expect(formatOfferPriceInput(1200)).toBe('12');
    expect(formatOfferPriceInput(1299)).toBe('12.99');
    expect(formatOfferPrice(null)).toBe('No price set');
    expect(formatOfferPrice(1299)).toBe('$12.99');
    expect(formatOfferPrice(500, 'eur')).toBe('5 EUR');
  });
});

describe('offer helpers', () => {
  it('caps size-set counts and item lengths', () => {
    const tooMany = Array.from({ length: OFFER_SIZE_SET_MAX + 1 }, (_, index) => `size ${index}`).join(', ');
    expect(() => parseOfferSizeSet(tooMany)).toThrow(/or fewer/);
    expect(() => parseOfferSizeSet('x'.repeat(41))).toThrow(/40 characters or fewer/);
  });

  it('requires offer and roll ids', () => {
    expect(parseOfferId(' o1 ')).toBe('o1');
    expect(() => parseOfferId('')).toThrow(/Choose an offer/);
    expect(parseOfferRollId(' r1 ')).toBe('r1');
    expect(() => parseOfferRollId(undefined)).toThrow(/Choose an artwork/);
  });

  it('formats stored lists, counts, and compliance labels', () => {
    expect(offerSizeSetText(['5x7', '8x10'])).toBe('5x7, 8x10');
    expect(offerArtworkCount(0)).toBe('0 artworks');
    expect(offerArtworkCount(1)).toBe('1 artwork');
    expect(offerArtworkCount(3)).toBe('3 artworks');
    expect(offerComplianceLabel(null)).toBe('None');
    expect(offerComplianceLabel('cleared')).toBe('Cleared');
  });
});
