import { describe, expect, it } from 'vitest';
import { clampUnit } from './clamp-unit.js';

describe('clampUnit (BENCH-04)', () => {
  it('clamps into [0, 1]', () => {
    expect(clampUnit(-0.2)).toBe(0);
    expect(clampUnit(0.25)).toBe(0.25);
    expect(clampUnit(1.5)).toBe(1);
  });

  it('maps non-finite input to 0', () => {
    expect(clampUnit(Number.NaN)).toBe(0);
    expect(clampUnit(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
