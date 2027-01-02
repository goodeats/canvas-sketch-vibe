import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  expandSmoothMotionSteps,
  lerpRecipe,
  SMOOTH_MOTION_STEPS,
  smoothMotionCompatibility,
  smoothMotionThreadCompatibility
} from './smooth-motion';

const fixtures = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../../packages/triangle-core/fixtures/recipes/v1'
);

function loadFixture(name: string) {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as Record<string, unknown>;
}

function withColumns(recipe: Record<string, unknown>, columns: number) {
  const copy = structuredClone(recipe);
  const layer = (copy.layers as Record<string, unknown>[])[0]!;
  const designs = layer.designs as Record<string, unknown>;
  const layout = designs.layout as Record<string, unknown>;
  designs.layout = { ...layout, columns };
  return copy;
}

describe('smoothMotionCompatibility (PAT-506)', () => {
  const base = loadFixture('grid-minimal.json');

  it('accepts the same structure with numeric layout changes', () => {
    const from = { recipe: withColumns(base, 5), engineVersion: '2.22.0', seed: 'a' };
    const to = { recipe: withColumns(base, 9), engineVersion: '2.22.0', seed: 'a' };
    expect(smoothMotionCompatibility(from, to)).toEqual({
      ok: true,
      paths: ['layers.0.designs.layout.columns']
    });
  });

  it('rejects different engines', () => {
    const from = { recipe: base, engineVersion: '2.21.0', seed: 'a' };
    const to = { recipe: base, engineVersion: '2.22.0', seed: 'a' };
    expect(smoothMotionCompatibility(from, to)).toEqual({
      ok: false,
      reason: 'Frames use different engines.'
    });
  });

  it('rejects seed-only differences', () => {
    const from = { recipe: base, engineVersion: '2.22.0', seed: 'a' };
    const to = { recipe: base, engineVersion: '2.22.0', seed: 'b' };
    expect(smoothMotionCompatibility(from, to)).toEqual({
      ok: false,
      reason: 'These frames only differ by seed.'
    });
  });

  it('rejects identical recipes', () => {
    const frame = { recipe: base, engineVersion: '2.22.0', seed: 'a' };
    expect(smoothMotionCompatibility(frame, frame)).toEqual({
      ok: false,
      reason: 'These frames share the same recipe.'
    });
  });

  it('rejects different layout styles', () => {
    const other = structuredClone(base);
    const layer = (other.layers as Record<string, unknown>[])[0]!;
    const designs = layer.designs as Record<string, unknown>;
    designs.layout = { style: 'random', count: 40 };
    expect(
      smoothMotionCompatibility(
        { recipe: base, engineVersion: '2.22.0', seed: 'a' },
        { recipe: other, engineVersion: '2.22.0', seed: 'a' }
      )
    ).toEqual({ ok: false, reason: 'Frames have different design structure.' });
  });
});

describe('lerpRecipe / expandSmoothMotionSteps (PAT-506)', () => {
  const base = loadFixture('grid-minimal.json');

  it('lerps integer columns with rounding', () => {
    const from = withColumns(base, 4);
    const to = withColumns(base, 10);
    const mid = lerpRecipe(from, to, 0.5) as typeof from;
    const layout = ((mid.layers as Record<string, unknown>[])[0]!.designs as Record<string, unknown>)
      .layout as Record<string, unknown>;
    expect(layout.columns).toBe(7);
  });

  it('expands exclusive in-between steps', () => {
    const from = withColumns(base, 0);
    const to = withColumns(base, 10);
    const steps = expandSmoothMotionSteps(from, to, 4);
    expect(SMOOTH_MOTION_STEPS).toBe(4);
    expect(steps).toHaveLength(4);
    const columns = steps.map((recipe) => {
      const layer = (recipe as Record<string, unknown>).layers as Record<string, unknown>[];
      return ((layer[0]!.designs as Record<string, unknown>).layout as Record<string, unknown>).columns;
    });
    expect(columns).toEqual([2, 4, 6, 8]);
  });
});

describe('smoothMotionThreadCompatibility (PAT-506)', () => {
  const base = loadFixture('grid-minimal.json');

  it('requires every adjacent pair to be compatible', () => {
    const frames = [
      { recipe: withColumns(base, 4), engineVersion: '2.22.0', seed: 'a' },
      { recipe: withColumns(base, 6), engineVersion: '2.22.0', seed: 'a' },
      { recipe: withColumns(base, 8), engineVersion: '2.22.0', seed: 'a' }
    ];
    expect(smoothMotionThreadCompatibility(frames).ok).toBe(true);
  });

  it('surfaces the first incompatible pair reason', () => {
    const frames = [
      { recipe: withColumns(base, 4), engineVersion: '2.22.0', seed: 'a' },
      { recipe: withColumns(base, 4), engineVersion: '2.22.0', seed: 'b' }
    ];
    expect(smoothMotionThreadCompatibility(frames)).toEqual({
      ok: false,
      reason: 'These frames only differ by seed.'
    });
  });
});
