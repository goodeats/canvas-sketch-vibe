import { describe, expect, it } from 'vitest';
import { numberInputError } from './number-input';

describe('numeric edits', () => {
  it.each(['', '-', '.', '1e', 'Infinity', '0x12'])('keeps %j out of the preview', (text) => {
    expect(numberInputError(text, {})).toBeTruthy();
  });
  it.each(['-5', '.3', '0.3', '0.'])('accepts %j for a coordinate', (text) => {
    expect(numberInputError(text, {})).toBeUndefined();
  });
  it.each(['2', '5', '0.35'])('accepts size %s independently of slider increments', (text) => {
    expect(numberInputError(text, { min: 0.01, max: 100 })).toBeUndefined();
  });
  it('only exempts unchanged saved counts from the limit', () => {
    const limits = { count: true, min: 1 };
    expect(numberInputError('5000', limits, false)).toBeUndefined();
    expect(numberInputError('5000', limits)).toBeTruthy();
    expect(numberInputError('3000', limits)).toBeUndefined();
    expect(numberInputError('2.5', limits)).toBeTruthy();
    expect(numberInputError('0', limits)).toBeTruthy();
  });
});
