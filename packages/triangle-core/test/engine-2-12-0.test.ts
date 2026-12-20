import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ENGINE_VERSION,
  generate,
  isReleasedEngine,
  layerUsesDesignLists,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderSvg,
  resolveStackedDesigns,
  type Scene
} from '../src/index.js';
import { recipeV1 } from '../src/recipe/schema-v1.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

function layerRecipe(designs: Record<string, unknown>, canvas: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    canvas: { width: 120, height: 120, background: '#111111', ...canvas },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#111111', '#222222', '#333333', '#444444'],
          fill: { basis: 'palette-selected' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          ...designs
        }
      }
    ]
  };
}

function itemSizes(scene: Scene): number[] {
  return scene.items.map((item) => item.size);
}

function itemRotations(scene: Scene): number[] {
  return scene.items.map((item) => item.rotation);
}

describe('engine 2.12.0 stackable design lists (PAT-264)', () => {
  it('is a released engine under the current tip', () => {
    expect(isReleasedEngine('2.12.0')).toBe(true);
  });

  it('advertises single-valued design lists on the recipe JSON Schema', () => {
    const schema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as {
      properties: {
        layers: {
          items: { properties: { designs: { properties: Record<string, { description?: string }> } } };
        };
      };
    };
    const designs = schema.properties.layers.items.properties.designs.properties;
    for (const key of ['layouts', 'sizes', 'palettes', 'rotates', 'lines', 'tones', 'placements', 'images']) {
      expect(designs[key]?.description).toContain('2.12.0');
      expect(designs[key]?.description).toContain('topmost visible');
    }
  });

  it('keeps every fixture without design lists byte-identical to 2.11.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      if (
        recipe.layers.some((layer) => layerUsesDesignLists(layer.designs) || layerUsesWeightedPalettes(layer))
      ) {
        continue;
      }
      const previous = generate(recipe, goldenSeed, '2.11.0');
      const current = generate(recipe, goldenSeed, '2.12.0');
      expect(current.engineVersion).toBe('2.12.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('rejects design lists on older engine pins', () => {
    const recipe = parseRecipe(
      layerRecipe({
        layouts: [
          { style: 'grid', rows: 2, columns: 2 },
          { style: 'random', count: 4 }
        ]
      })
    );
    expect(() => generate(recipe, goldenSeed, '2.11.0')).toThrow(
      /layers\[0\]\.designs\.layouts requires engine 2\.12\.0 or later; engine 2\.11\.0 does not support design lists/
    );
    expect(() => generate(recipe, goldenSeed, '2.10.0')).toThrow(/does not support design lists/);
  });

  it('requires ids to be all-or-none and unique, and caps lists at 8', () => {
    expect(() =>
      parseRecipe(
        layerRecipe({
          sizes: [
            { id: 'a', min: 10, max: 10 },
            { min: 20, max: 20 }
          ]
        })
      )
    ).toThrow(/must set id on every entry or on none/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          sizes: [
            { id: 'a', min: 10, max: 10 },
            { id: 'a', min: 20, max: 20 }
          ]
        })
      )
    ).toThrow(/ids must be unique/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          sizes: Array.from({ length: 9 }, () => ({ min: 10, max: 10 }))
        })
      )
    ).toThrow(/sizes/);
  });

  it('uses the topmost visible entry and falls back to the singular when all are hidden', () => {
    const expected = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 24, max: 24 },
          rotate: { basis: 'defined', value: 30 }
        })
      ),
      goldenSeed
    );
    const topmost = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 1 },
          layouts: [
            { style: 'random', count: 1, id: 'bottom' },
            { style: 'grid', rows: 3, columns: 3, id: 'mid', hidden: true },
            { style: 'grid', rows: 2, columns: 2, id: 'top' }
          ],
          size: { min: 10, max: 10 },
          sizes: [
            { id: 'small', min: 8, max: 8, hidden: true },
            { id: 'large', min: 24, max: 24 }
          ],
          rotate: { basis: 'defined', value: 0 },
          rotates: [
            { id: 'flat', basis: 'defined', value: 0, hidden: true },
            { id: 'tilt', basis: 'defined', value: 30 }
          ]
        })
      ),
      goldenSeed
    );
    expect(topmost.engineVersion).toBe(ENGINE_VERSION);
    expect(topmost.items).toHaveLength(4);
    expect(artwork(topmost)).toEqual(artwork(expected));
    expect(itemRotations(topmost)).toEqual(itemRotations(expected));
    expect(itemSizes(topmost)).toEqual(itemSizes(expected));

    const allHidden = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          layouts: [{ style: 'random', count: 8, hidden: true }],
          size: { min: 20, max: 20 },
          sizes: [{ min: 8, max: 8, hidden: true }],
          rotate: { basis: 'defined', value: 15 },
          rotates: [{ basis: 'defined', value: 90, hidden: true }]
        })
      ),
      goldenSeed
    );
    const singular = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 20, max: 20 },
          rotate: { basis: 'defined', value: 15 }
        })
      ),
      goldenSeed
    );
    expect(artwork(allHidden)).toEqual(artwork(singular));
    expect(renderSvg(allHidden)).toBe(renderSvg(singular));
  });

  it('keeps a one-visible list that matches the singular byte-identical', () => {
    const singular = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 20, max: 20 },
          palette: ['#abcdef'],
          fill: { basis: 'defined', color: '#abcdef' },
          rotate: { basis: 'defined', value: 15 }
        })
      ),
      goldenSeed
    );
    const listed = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 99 },
          layouts: [
            { style: 'random', count: 40, hidden: true },
            { style: 'grid', rows: 2, columns: 2 }
          ],
          size: { min: 8, max: 8 },
          sizes: [
            { min: 8, max: 8, hidden: true },
            { min: 20, max: 20 }
          ],
          palette: ['#111111'],
          palettes: [{ colors: ['#111111'], hidden: true }, { colors: ['#abcdef'] }],
          fill: { basis: 'defined', color: '#abcdef' },
          rotate: { basis: 'defined', value: 0 },
          rotates: [
            { basis: 'defined', value: 0, hidden: true },
            { basis: 'defined', value: 15 }
          ]
        })
      ),
      goldenSeed
    );
    expect(artwork(listed)).toEqual(artwork(singular));
    expect(renderSvg(listed)).toBe(renderSvg(singular));
  });

  it('does not change RNG streams when a lower entry is hidden or a higher variant is appended', () => {
    const base = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 6 },
          layouts: [{ style: 'random', count: 6, id: 'active' }],
          fill: { basis: 'palette-random' }
        })
      ),
      goldenSeed
    );
    const withHiddenBelow = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          layouts: [
            { style: 'grid', rows: 4, columns: 4, id: 'ghost', hidden: true },
            { style: 'random', count: 6, id: 'active' }
          ],
          fill: { basis: 'palette-random' }
        })
      ),
      goldenSeed
    );
    expect(artwork(withHiddenBelow)).toEqual(artwork(base));

    const withHiddenAbove = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 6 },
          layouts: [
            { style: 'random', count: 6, id: 'active' },
            { style: 'grid', rows: 3, columns: 3, id: 'alt', hidden: true }
          ],
          fill: { basis: 'palette-random' }
        })
      ),
      goldenSeed
    );
    expect(artwork(withHiddenAbove)).toEqual(artwork(base));
  });

  it('picks the topmost visible palette colors', () => {
    const scene = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 1 },
          palette: ['#111111'],
          palettes: [
            { id: 'a', colors: ['#ff0000'], hidden: true },
            { id: 'b', colors: ['#00ff00'] },
            { id: 'c', colors: ['#0000ff'], hidden: true }
          ],
          fill: { basis: 'palette-selected' }
        })
      ),
      goldenSeed
    );
    expect(scene.items[0]?.fill).toBe('#00ff00');
  });

  it('resolves stacked designs for callers without mutating the recipe', () => {
    const recipe = parseRecipe(
      layerRecipe({
        layouts: [
          { style: 'random', count: 3, hidden: true },
          { style: 'grid', rows: 2, columns: 2 }
        ],
        sizes: [{ min: 12, max: 12 }],
        palettes: [{ colors: ['#aabbcc'] }]
      })
    );
    const resolved = resolveStackedDesigns(recipe.layers[0]!.designs);
    expect(resolved.layout).toEqual({ style: 'grid', rows: 2, columns: 2 });
    expect(resolved.size).toMatchObject({ min: 12, max: 12 });
    expect(resolved.palette).toEqual(['#aabbcc']);
    expect(resolved.layouts).toBeUndefined();
    expect(recipe.layers[0]!.designs.layouts).toHaveLength(2);
  });

  it('still stacks fills and strokes bottom to top after resolving other lists', () => {
    const scene = generate(
      parseRecipe(
        layerRecipe({
          layouts: [{ style: 'random', count: 1 }],
          fill: { basis: 'none' },
          fills: [
            { basis: 'defined', color: '#f4a261', id: 'gold' },
            { basis: 'defined', color: '#e76f51', id: 'wash', opacity: 0.5 }
          ],
          stroke: { basis: 'none' },
          strokes: [{ basis: 'defined', color: '#e9c46a', id: 'ink' }]
        })
      ),
      goldenSeed
    );
    expect(scene.items[0]?.paints?.map((paint) => paint.fill ?? paint.stroke)).toEqual([
      '#f4a261',
      '#e76f51',
      '#e9c46a'
    ]);
  });
});
