import { describe, expect, it } from 'vitest';
import { frameSeed, SEED_MODES } from '../src/sequence/seed-mode.js';

describe('frameSeed', () => {
  it('returns the base seed unchanged for stable at any index', () => {
    for (const index of [0, 1, 2, 99]) {
      expect(frameSeed('lock', index, 'stable')).toBe('lock');
    }
  });

  it('derives a deterministic per-frame seed for boil', () => {
    expect(frameSeed('lock', 0, 'boil')).toBe(frameSeed('lock', 0, 'boil'));
    expect(frameSeed('lock', 1, 'boil')).toBe(frameSeed('lock', 1, 'boil'));
  });

  it('differs across indexes and from the base seed for boil', () => {
    const seeds = [0, 1, 2].map((index) => frameSeed('lock', index, 'boil'));
    expect(new Set(seeds).size).toBe(seeds.length);
    for (const seed of seeds) {
      expect(seed).not.toBe('lock');
    }
  });
});

describe('SEED_MODES', () => {
  it('lists stable first and then boil', () => {
    expect(SEED_MODES).toEqual(['stable', 'boil']);
  });
});
