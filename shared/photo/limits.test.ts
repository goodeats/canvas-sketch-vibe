import { describe, expect, it } from 'vitest';
import {
  dimensionsForMaxEdge,
  nextMaxEdge,
  PHOTO_DOWNSCALE_FACTOR,
  PHOTO_FIT_MAX_ATTEMPTS
} from './limits.js';

describe('photo limit constants', () => {
  it('uses a 0.85 downscale factor and at most 32 fit attempts', () => {
    expect(PHOTO_DOWNSCALE_FACTOR).toBe(0.85);
    expect(PHOTO_FIT_MAX_ATTEMPTS).toBe(32);
  });
});

describe('dimensionsForMaxEdge', () => {
  it('returns the input unchanged when the long edge is within maxEdge', () => {
    expect(dimensionsForMaxEdge(800, 600, 1024)).toEqual({ width: 800, height: 600 });
  });

  it('returns the input unchanged when the long edge equals maxEdge', () => {
    expect(dimensionsForMaxEdge(1024, 1024, 1024)).toEqual({ width: 1024, height: 1024 });
  });

  it('scales a landscape image so its width becomes maxEdge', () => {
    expect(dimensionsForMaxEdge(4000, 3000, 1024)).toEqual({ width: 1024, height: 768 });
  });

  it('scales a portrait image so its height becomes maxEdge', () => {
    expect(dimensionsForMaxEdge(3000, 4000, 1024)).toEqual({ width: 768, height: 1024 });
  });

  it('floors the scaled short edge', () => {
    expect(dimensionsForMaxEdge(2000, 1000, 999)).toEqual({ width: 999, height: 499 });
  });

  it('never returns an edge below 1 pixel', () => {
    expect(dimensionsForMaxEdge(10000, 1, 1024)).toEqual({ width: 1024, height: 1 });
    expect(dimensionsForMaxEdge(1, 10000, 100)).toEqual({ width: 1, height: 100 });
  });
});

describe('nextMaxEdge', () => {
  it('returns floor(maxEdge * 0.85)', () => {
    expect(nextMaxEdge(1024)).toBe(870);
    expect(nextMaxEdge(512)).toBe(435);
    expect(nextMaxEdge(7)).toBe(5);
  });

  it('returns 1 when the next edge is exactly 1', () => {
    expect(nextMaxEdge(2)).toBe(1);
  });

  it('returns null when the edge cannot shrink any further', () => {
    expect(nextMaxEdge(1)).toBeNull();
    expect(nextMaxEdge(0)).toBeNull();
  });
});
