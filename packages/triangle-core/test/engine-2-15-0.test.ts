import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, isReleasedEngine, parseRecipe, renderSvg } from '../src/index.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

describe('engine 2.15.0 sierpinski layout (PAT-227)', () => {
  it('remains available after the layer region release', () => {
    expect(isReleasedEngine(ENGINE_VERSION)).toBe(true);
    expect(isReleasedEngine('2.15.0')).toBe(true);
  });

  it('preserves prior fixture artwork through the current engine', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      const current = generate(recipe, goldenSeed, '2.15.0');
      expect(current.engineVersion).toBe('2.15.0');
      const next = generate(recipe, goldenSeed, '2.16.0');
      expect(artwork(next), file).toEqual(artwork(current));
      expect(renderSvg(next), file).toBe(renderSvg(current));
      const latest = generate(recipe, goldenSeed);
      expect(artwork(latest), file).toEqual(artwork(next));
      expect(renderSvg(latest), file).toBe(renderSvg(next));
      if (usesSierpinski(recipe)) continue;
      const previous = generate(recipe, goldenSeed, '2.14.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });
});
