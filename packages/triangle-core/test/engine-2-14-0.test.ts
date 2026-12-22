import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateField, generate, parseRecipe, renderSvg, type Scene } from '../src/index.js';
import { usesSierpinski } from './layout-helpers.js';

const fixtures = join(import.meta.dirname, '..', 'fixtures');
const recipes = join(fixtures, 'recipes', 'v1');
const compat = join(fixtures, 'engine-compat', '2.14.0');
const breathingGrid = parseRecipe(
  JSON.parse(readFileSync(join(fixtures, 'loops', 'breathing-grid.json'), 'utf8'))
);
const seed = 'golden';

function atPhase(phase: number) {
  return parseRecipe({
    ...breathingGrid,
    layers: breathingGrid.layers.map((layer) => ({
      ...layer,
      designs: {
        ...layer.designs,
        fields: layer.designs.fields?.map((field) => (field.type === 'wave' ? { ...field, phase } : field))
      }
    }))
  });
}

describe('2.14.0 eased waves', () => {
  it('matches the frozen breathing-grid scene and SVG at its exact pin', () => {
    const scene = generate(breathingGrid, seed, '2.14.0');
    const golden = JSON.parse(readFileSync(join(compat, 'breathing-grid.scene.json'), 'utf8')) as Scene;
    expect(scene).toEqual(golden);
    expect(renderSvg(scene)).toBe(readFileSync(join(compat, 'breathing-grid.svg'), 'utf8'));
  });

  it('moves a size wave through a fixed grid and closes the loop exactly', () => {
    const start = generate(atPhase(0), seed, '2.14.0');
    const quarter = generate(atPhase(0.25), seed, '2.14.0');
    const end = generate(atPhase(1), seed, '2.14.0');
    const withoutSizes = ({ items }: Scene) => items.map(({ size: _size, ...item }) => item);
    const sizes = ({ items }: Scene) => items.map((item) => item.size);
    expect(start.items).toHaveLength(45);
    expect(start.items.every((item) => item.id !== undefined)).toBe(true);
    expect(withoutSizes(quarter)).toEqual(withoutSizes(start));
    expect(sizes(start).slice(0, 9)).not.toEqual(sizes(quarter).slice(0, 9));
    expect(new Set(sizes(start).slice(0, 9)).size).toBeGreaterThan(1);
    expect([...sizes(start), ...sizes(quarter)].every((size) => size >= 10 && size <= 48)).toBe(true);
    expect(end).toEqual(start);
  });

  it('applies the quintic curve to the sampled wave before mapping its range', () => {
    const recipe = atPhase(1 / 12);
    const field = recipe.layers[0]?.designs.fields?.[0];
    if (field?.type !== 'wave') throw new Error('Expected a wave field in the breathing-grid fixture');
    const raw = evaluateField({ ...field, easing: undefined }, 0, 0.5);
    const eased = evaluateField(field, 0, 0.5);
    expect(raw).toBeCloseTo(10 + 0.75 * 38);
    expect(eased).toBeCloseTo(10 + 0.896484375 * 38);
    const scene = generate(recipe, seed, '2.14.0');
    for (const { x, y, size } of scene.items) {
      expect(size).toBeCloseTo(evaluateField(field, x / recipe.canvas.width, y / recipe.canvas.height));
    }
  });

  it('rejects easing on an older pin', () => {
    expect(() => generate(breathingGrid, seed, '2.13.0')).toThrow(
      /layers\[0\]\.designs\.fields\[0\]\.easing requires engine 2\.14\.0 or later/
    );
  });

  it('keeps existing recipe geometry, item identity, and SVG identical to 2.13.0', () => {
    const files = readdirSync(recipes).filter((name) => name.endsWith('.json'));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipes, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      const previous = generate(recipe, seed, '2.13.0');
      const current = generate(recipe, seed, '2.14.0');
      expect(current, file).toEqual({ ...previous, engineVersion: '2.14.0' });
      expect(renderSvg(current), file).toBe(renderSvg(previous));
    }
  });
});
