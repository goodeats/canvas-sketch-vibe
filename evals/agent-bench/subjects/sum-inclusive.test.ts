import { describe, expect, it } from 'vitest';
import { sumInclusive } from './sum-inclusive.js';

describe('sumInclusive (BENCH-02)', () => {
  it('sums an inclusive integer range', () => {
    expect(sumInclusive(1, 3)).toBe(6);
    expect(sumInclusive(0, 0)).toBe(0);
    expect(sumInclusive(-2, 2)).toBe(0);
  });

  it('returns 0 when to < from', () => {
    expect(sumInclusive(5, 2)).toBe(0);
  });
});
