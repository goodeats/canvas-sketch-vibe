import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, parseRecipe, renderSvg } from '../src/index.js';
import type { Scene } from '../src/scene.js';
import { historicalMatrixCases, seedsFor } from './historical-matrix-cases.js';

const matrix = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '..', 'fixtures', 'engines', '1.0.0', 'historical-matrix.json'),
    'utf8'
  )
) as {
  engineVersion: string;
  provenance: { sourceCommit: string; recordedBy: string; runtime: Record<string, string> };
  cases: { id: string; seed: string; recipe: unknown; scene: Scene; svg: string }[];
};

describe('historical engine 1.0.0 fixture matrix', () => {
  it('records how the goldens were produced', () => {
    expect(matrix.provenance.sourceCommit).toBe('a629d1abecdbcdee8e5700d803076ed145c45dcf');
    expect(matrix.provenance.recordedBy).toContain('write-historical-matrix.ts');
    expect(matrix.provenance.runtime.svg).toBe('src/engines/svg-v1-0-0.ts');
    expect(matrix.provenance.runtime.pngRasterizer).toContain('resvg');
  });

  it('covers every fill/stroke basis, rotate basis, size format, multiple seeds, and a non-square canvas', () => {
    expect(matrix.engineVersion).toBe('1.0.0');
    const ids = new Set(historicalMatrixCases.map((entry) => entry.id));
    expect([...ids].some((id) => id.startsWith('fill-'))).toBe(true);
    expect([...ids].some((id) => id.startsWith('stroke-'))).toBe(true);
    expect([...ids].some((id) => id.startsWith('rotate-'))).toBe(true);
    expect(ids.has('size-percent-canvas-width')).toBe(true);
    expect(ids.has('size-percent-canvas-height')).toBe(true);
    expect(ids.has('size-pixel')).toBe(true);
    expect(ids.has('layout-random')).toBe(true);
    expect(ids.has('canvas-nonsquare')).toBe(true);
    expect(ids.size).toBe(historicalMatrixCases.length);
    expect(matrix.cases.length).toBeGreaterThan(historicalMatrixCases.length);
  });

  it('defines the same cases the goldens were frozen from', () => {
    const expected = historicalMatrixCases.flatMap(({ id, recipe }) =>
      seedsFor(id).map((seed) => ({ id, seed, recipe }))
    );
    expect(matrix.cases.map(({ id, seed, recipe }) => ({ id, seed, recipe }))).toEqual(expected);
  });

  for (const frozen of matrix.cases) {
    it(`${frozen.id} seed ${frozen.seed}: dispatcher 1.0.0 matches frozen scene JSON and SVG`, () => {
      expect(frozen.scene.engineVersion).toBe('1.0.0');
      const scene = generate(parseRecipe(frozen.recipe), frozen.seed, '1.0.0');
      expect(scene).toEqual(frozen.scene);
      expect(renderSvg(scene)).toBe(frozen.svg);
      const current = generate(parseRecipe(frozen.recipe), frozen.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      const { engineVersion: _pinned, ...pinnedArtwork } = scene;
      const { engineVersion: _current, ...currentArtwork } = current;
      expect(currentArtwork).toEqual(pinnedArtwork);
      expect(renderSvg(current)).toBe(frozen.svg);
    });
  }
});
