import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  pickWeightedPaletteColor,
  RecipeError,
  renderSvg,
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
          layout: { style: 'grid', rows: 4, columns: 4 },
          size: { min: 18, max: 18, format: 'percent', basis: 'canvas-width' },
          palette: ['#111111', '#222222', '#333333', '#444444'],
          fill: { basis: 'palette-random' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          ...designs
        }
      }
    ]
  };
}

function fillColors(scene: Scene): Array<string | null> {
  return scene.items.map((item) => item.fill);
}

describe('engine 2.13.0 weighted palette entries (PAT-90)', () => {
  it('is a released engine', () => {
    expect(isReleasedEngine('2.13.0')).toBe(true);
  });

  it('advertises weighted palette entries on the recipe JSON Schema', () => {
    const schema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as {
      properties: {
        layers: {
          items: { properties: { designs: { properties: Record<string, { description?: string }> } } };
        };
      };
    };
    const designs = schema.properties.layers.items.properties.designs.properties;
    expect(designs.palette?.description).toContain('2.13.0');
    expect(designs.palette?.description).toContain('weight');
    expect(designs.palettes?.description).toContain('weight');
  });

  it('keeps every fixture without weighted entries byte-identical to 2.12.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      if (recipe.layers.some((layer) => layerUsesWeightedPalettes(layer))) continue;
      const previous = generate(recipe, goldenSeed, '2.12.0');
      const current = generate(recipe, goldenSeed, '2.13.0');
      expect(current.engineVersion).toBe('2.13.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('rejects weighted palette entries on older engine pins', () => {
    const recipe = parseRecipe(
      layerRecipe({
        palette: [
          { color: '#94a3b8', weight: 9 },
          { color: '#f97316', weight: 1 }
        ]
      })
    );
    expect(() => generate(recipe, goldenSeed, '2.12.0')).toThrow(
      /weighted palette entry requires engine 2\.13\.0 or later; engine 2\.12\.0 does not support weighted palette entries/
    );
    expect(() => generate(recipe, goldenSeed, '2.11.0')).toThrow(/does not support weighted palette entries/);
  });

  it('rejects weighted entries inside stacked palettes[] on older pins', () => {
    const recipe = parseRecipe(
      layerRecipe({
        palette: ['#111111'],
        palettes: [
          {
            colors: [
              { color: '#94a3b8', weight: 5 },
              { color: '#f97316', weight: 1 }
            ]
          }
        ]
      })
    );
    expect(() => generate(recipe, goldenSeed, '2.12.0')).toThrow(/does not support weighted palette entries/);
  });

  it('rejects non-positive and non-finite weights at parse time', () => {
    expect(() =>
      parseRecipe(
        layerRecipe({
          palette: [{ color: '#ff0000', weight: 0 }]
        })
      )
    ).toThrow(RecipeError);
    expect(() =>
      parseRecipe(
        layerRecipe({
          palette: [{ color: '#ff0000', weight: -1 }]
        })
      )
    ).toThrow(RecipeError);
    expect(() =>
      parseRecipe(
        layerRecipe({
          palette: [{ color: '#ff0000', weight: Number.NaN }]
        })
      )
    ).toThrow(RecipeError);
  });

  it('matches plain-hex palette-random when weights are equal (single RNG draw)', () => {
    const plain = generate(
      parseRecipe(
        layerRecipe({
          palette: ['#aabbcc', '#ddeeff', '#112233'],
          fill: { basis: 'palette-random' }
        })
      ),
      goldenSeed,
      '2.13.0'
    );
    const weighted = generate(
      parseRecipe(
        layerRecipe({
          palette: [
            { color: '#aabbcc', weight: 1 },
            { color: '#ddeeff', weight: 1 },
            { color: '#112233', weight: 1 }
          ],
          fill: { basis: 'palette-random' }
        })
      ),
      goldenSeed,
      '2.13.0'
    );
    expect(artwork(weighted)).toEqual(artwork(plain));
    expect(renderSvg(weighted)).toBe(renderSvg(plain));
    expect(artwork(plain)).toEqual(
      artwork(
        generate(
          parseRecipe(
            layerRecipe({
              palette: ['#aabbcc', '#ddeeff', '#112233'],
              fill: { basis: 'palette-random' }
            })
          ),
          goldenSeed,
          '2.12.0'
        )
      )
    );
  });

  it('picks by cumulative weight with one unit float (equal weights ≡ floor)', () => {
    const colors = ['#111111', '#222222', '#333333', '#444444'];
    for (const u of [0, 0.1, 0.249999, 0.25, 0.5, 0.749999, 0.75, 0.999999]) {
      const plainIndex = Math.floor(u * colors.length);
      const weighted = pickWeightedPaletteColor(
        colors.map((color) => ({ color, weight: 1 })),
        u
      );
      expect(weighted).toBe(colors[plainIndex]!);
    }
  });

  it('biases palette-random toward higher weights while staying deterministic', () => {
    const recipe = parseRecipe(
      layerRecipe({
        layout: { style: 'grid', rows: 10, columns: 10 },
        palette: [
          { color: '#94a3b8', weight: 99 },
          { color: '#f97316', weight: 1 }
        ],
        fill: { basis: 'palette-random' }
      })
    );
    const first = generate(recipe, 'weight-bias', '2.13.0');
    const second = generate(recipe, 'weight-bias', '2.13.0');
    expect(artwork(second)).toEqual(artwork(first));
    const fills = fillColors(first);
    const ground = fills.filter((color) => color === '#94a3b8').length;
    const accent = fills.filter((color) => color === '#f97316').length;
    expect(ground + accent).toBe(fills.length);
    expect(ground).toBeGreaterThan(accent);
    expect(ground).toBeGreaterThan(80);
  });

  it('ignores weights for palette-loop and palette-selected order', () => {
    const loop = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          palette: [
            { color: '#111111', weight: 50 },
            { color: '#222222', weight: 1 },
            { color: '#333333', weight: 1 },
            { color: '#444444', weight: 1 }
          ],
          fill: { basis: 'palette-loop' }
        })
      ),
      goldenSeed,
      '2.13.0'
    );
    expect(fillColors(loop)).toEqual(['#111111', '#222222', '#333333', '#444444']);

    const selected = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'grid', rows: 2, columns: 2 },
          palette: [
            { color: '#abcdef', weight: 1 },
            { color: '#000000', weight: 99 }
          ],
          fill: { basis: 'palette-selected' }
        })
      ),
      goldenSeed,
      '2.13.0'
    );
    expect(fillColors(selected)).toEqual(['#abcdef', '#abcdef', '#abcdef', '#abcdef']);
  });

  it('applies weights through stacked palettes[] and paint-list palette-random strokes', () => {
    const stacked = generate(
      parseRecipe(
        layerRecipe({
          palette: ['#000000'],
          palettes: [
            {
              colors: [
                { color: '#94a3b8', weight: 20 },
                { color: '#f97316', weight: 1 }
              ]
            }
          ],
          fill: { basis: 'palette-random' }
        })
      ),
      'stack-weights',
      '2.13.0'
    );
    const fills = fillColors(stacked);
    expect(fills.filter((color) => color === '#94a3b8').length).toBeGreaterThan(
      fills.filter((color) => color === '#f97316').length
    );

    const painted = generate(
      parseRecipe(
        layerRecipe({
          palette: [
            { color: '#111111', weight: 9 },
            { color: '#ff00aa', weight: 1 }
          ],
          fill: { basis: 'none' },
          fills: [{ basis: 'palette-random' }],
          stroke: { basis: 'none' },
          strokes: [{ basis: 'palette-random', line: { width: 2, format: 'percent', basis: 'size' } }]
        })
      ),
      'paint-weights',
      '2.13.0'
    );
    expect(painted.items[0]?.paints?.length).toBe(2);
    const fillPaints = painted.items.map((item) => item.paints?.[0]?.fill);
    expect(fillPaints.filter((color) => color === '#111111').length).toBeGreaterThan(
      fillPaints.filter((color) => color === '#ff00aa').length
    );
  });

  it('renders the weighted-palette showcase fixture on 2.13.0', () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'weighted-palette.json'), 'utf8')));
    expect(recipe.layers.some((layer) => layerUsesWeightedPalettes(layer))).toBe(true);
    const scene = generate(recipe, goldenSeed, '2.13.0');
    expect(scene.engineVersion).toBe('2.13.0');
    expect(scene.items.length).toBe(64);
    const svg = renderSvg(scene);
    expect(svg).toContain('<svg');
    expect(svg).toContain('#f97316');
  });
});
