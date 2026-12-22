import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  applyToneHex,
  assertItemBudget,
  ENGINE_VERSION,
  generate,
  ITEM_BUDGET,
  isReleasedEngine,
  layerPaintedItemCount,
  layerPaintPolygonsPerItem,
  layerUsesDesignLists,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderPlotSvg,
  renderSvg,
  type Scene
} from '../src/index.js';
import { recipeV1 } from '../src/recipe/schema-v1.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';
import { quadrant2x2Uri } from './png-uri.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

const defined = (color: string, extra: Record<string, unknown> = {}) => ({
  basis: 'defined',
  color,
  ...extra
});

function layerRecipe(designs: Record<string, unknown>, canvas: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    canvas: { width: 120, height: 120, background: '#111111', ...canvas },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
          fill: { basis: 'none' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          ...designs
        }
      }
    ]
  };
}

function fillColumns(scene: Scene): Array<Array<string | null>> {
  return scene.items.map((item) =>
    (item.paints ?? []).filter((paint) => paint.stroke === null).map((paint) => paint.fill)
  );
}

function byIndex<T>(rows: T[][]): T[][] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, index) => rows.map((row) => row[index]!));
}

describe('engine 2.11.0 stackable fills and strokes (PAT-262)', () => {
  it('is a released engine', () => {
    expect(isReleasedEngine('2.11.0')).toBe(true);
  });

  it('advertises fills and strokes on the recipe JSON Schema', () => {
    const schema = z.toJSONSchema(recipeV1, { io: 'input' }) as unknown as {
      properties: {
        layers: {
          items: { properties: { designs: { properties: Record<string, { description?: string }> } } };
        };
      };
    };
    const designs = schema.properties.layers.items.properties.designs.properties;
    expect(designs.fills?.description).toContain('2.11.0');
    expect(designs.strokes?.description).toContain('2.11.0');
  });

  it('keeps every fixture without paint lists byte-identical to 2.10.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      if (
        recipe.layers.some(
          (layer) =>
            layer.designs.fills !== undefined ||
            layer.designs.strokes !== undefined ||
            layerUsesDesignLists(layer.designs) ||
            layerUsesWeightedPalettes(layer)
        )
      ) {
        continue;
      }
      const previous = generate(recipe, goldenSeed, '2.10.0');
      const current = generate(recipe, goldenSeed, '2.11.0');
      expect(current.engineVersion).toBe('2.11.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('rejects paint lists on older engine pins', () => {
    const recipe = parseRecipe(
      layerRecipe({
        fills: [defined('#ff0000'), defined('#00ff00', { opacity: 0.5 })]
      })
    );
    expect(() => generate(recipe, goldenSeed, '2.10.0')).toThrow(
      /layers\[0\]\.designs\.fills requires engine 2\.11\.0 or later; engine 2\.10\.0 does not support paint lists/
    );
    expect(() => generate(recipe, goldenSeed, '1.0.0')).toThrow(/does not support paint lists/);
  });

  it('requires the singular slot to be none, and ids to be all-or-none and unique', () => {
    expect(() =>
      parseRecipe(
        layerRecipe({
          fill: { basis: 'defined', color: '#ff0000' },
          fills: [defined('#00ff00')]
        })
      )
    ).toThrow(/designs\.fills replaces designs\.fill/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          strokes: [defined('#ffffff')]
        })
      )
    ).not.toThrow();
    expect(() =>
      parseRecipe(
        layerRecipe({
          stroke: { basis: 'defined', color: '#ffffff' },
          strokes: [defined('#ffffff')]
        })
      )
    ).toThrow(/designs\.strokes replaces designs\.stroke/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          fills: [defined('#ff0000', { id: 'a' }), defined('#00ff00')]
        })
      )
    ).toThrow(/must set id on every paint or on none/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          fills: [defined('#ff0000', { id: 'a' }), defined('#00ff00', { id: 'a' })]
        })
      )
    ).toThrow(/paint ids must be unique/);
    expect(() =>
      parseRecipe(
        layerRecipe({
          fills: Array.from({ length: 9 }, () => defined('#ff0000'))
        })
      )
    ).toThrow(/fills/);
  });

  it('draws visible paints bottom to top and skips hidden ones', () => {
    const recipe = parseRecipe(
      layerRecipe({
        layout: { style: 'random', count: 1 },
        fills: [
          defined('#f4a261', { id: 'gold' }),
          defined('#e76f51', { id: 'wash', opacity: 0.45 }),
          defined('#abcdef', { id: 'ghost', hidden: true }),
          defined('#112233', { id: 'clear', opacity: 0 })
        ],
        strokes: [
          defined('#e9c46a', {
            id: 'ink',
            line: { width: 8, format: 'percent', basis: 'size' }
          }),
          defined('#f1faee', {
            id: 'edge',
            opacity: 0.8,
            line: { width: 2, format: 'percent', basis: 'size' }
          })
        ]
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    const item = scene.items[0]!;
    expect(item.paints?.map((paint) => paint.fill ?? paint.stroke)).toEqual([
      '#f4a261',
      '#e76f51',
      '#112233',
      '#e9c46a',
      '#f1faee'
    ]);
    expect(item.fill).toBe('#112233');
    expect(item.stroke).toBe('#f1faee');
    expect(item.paints?.[1]?.opacity).toBe(0.45);
    expect(item.paints?.[0]?.opacity).toBeUndefined();
    const svg = renderSvg(scene);
    const polygons = svg.match(/<polygon [^/]*\/>/g) ?? [];
    expect(polygons).toHaveLength(5);
    expect(polygons[0]).toContain('fill="#f4a261"');
    expect(polygons[0]).not.toContain('fill-opacity');
    expect(polygons[1]).toContain('fill="#e76f51"');
    expect(polygons[1]).toContain('fill-opacity="0.45"');
    expect(polygons[2]).toContain('fill-opacity="0"');
    expect(polygons[3]).toContain('stroke="#e9c46a"');
    expect(polygons[3]).not.toContain('stroke-opacity');
    expect(polygons[4]).toContain('stroke="#f1faee"');
    expect(polygons[4]).toContain('stroke-opacity="0.8"');
    expect(svg).not.toContain('#abcdef');
    expect(renderPlotSvg(scene)).toContain('#e9c46a');
    expect(renderPlotSvg(scene)).toContain('#f1faee');
    expect(renderPlotSvg(scene)).toContain('#f4a261');
  });

  it('keeps each paint stream when another paint is hidden, added, or reordered by id', () => {
    const random = (id?: string, extra: Record<string, unknown> = {}) => ({
      basis: 'palette-random',
      ...(id === undefined ? {} : { id }),
      ...extra
    });
    const pair = (fills: Array<Record<string, unknown>>) =>
      byIndex(fillColumns(generate(parseRecipe(layerRecipe({ fills })), goldenSeed)));

    const [first, second] = pair([random('a'), random('b')]);
    expect(first).not.toEqual(second);
    expect(pair([random('a', { hidden: true }), random('b')])).toEqual([second]);
    expect(pair([random('b'), random('a')])).toEqual([second, first]);
    expect(pair([random('a'), random('b'), defined('#ff00aa', { id: 'c' })])).toEqual([
      first,
      second,
      ['#ff00aa', '#ff00aa', '#ff00aa', '#ff00aa']
    ]);

    const indexed = pair([random(), random()]);
    expect(pair([{ ...random(), hidden: true }, random()])).toEqual([indexed[1]]);
    const moved = pair([random(), defined('#00ff00')]);
    const swapped = pair([defined('#00ff00'), random()]);
    expect(swapped[1]).not.toEqual(moved[0]);
    const idMoved = pair([random('rand'), defined('#00ff00', { id: 'solid' })]);
    const idSwapped = pair([defined('#00ff00', { id: 'solid' }), random('rand')]);
    expect(idSwapped[1]).toEqual(idMoved[0]);
    expect(idSwapped[0]).toEqual(['#00ff00', '#00ff00', '#00ff00', '#00ff00']);
  });

  it('insets geometry by the widest visible stroke and ignores a hidden wider stroke', () => {
    const line = (width: number) => ({ width, format: 'percent', basis: 'size' });
    const singular = generate(
      parseRecipe(
        layerRecipe({
          fill: defined('#f4a261'),
          stroke: defined('#e9c46a'),
          line: line(8)
        })
      ),
      goldenSeed
    );
    const listed = generate(
      parseRecipe(
        layerRecipe({
          fills: [defined('#f4a261')],
          strokes: [defined('#e9c46a', { line: line(8) })]
        })
      ),
      goldenSeed
    );
    expect(listed.items.map((item) => item.size)).toEqual(singular.items.map((item) => item.size));
    expect(listed.items.map((item) => ({ x: item.x, y: item.y }))).toEqual(
      singular.items.map((item) => ({ x: item.x, y: item.y }))
    );
    const withHiddenWider = generate(
      parseRecipe(
        layerRecipe({
          fills: [defined('#f4a261')],
          strokes: [
            defined('#ffffff', { hidden: true, line: line(40) }),
            defined('#e9c46a', { line: line(8) })
          ]
        })
      ),
      goldenSeed
    );
    expect(withHiddenWider.items.map((item) => item.size)).toEqual(singular.items.map((item) => item.size));
  });

  it('counts each visible paint toward the item budget and still floors an all-hidden list at one', () => {
    const many = (count: number, fills: Array<Record<string, unknown>>) =>
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count },
          fills
        })
      );
    const triple = many(100_000, [
      defined('#ff0000'),
      defined('#00ff00'),
      defined('#0000ff', { hidden: true })
    ]);
    expect(layerPaintPolygonsPerItem(triple.layers[0]!)).toBe(2);
    expect(layerPaintedItemCount(triple.canvas, triple.layers[0]!)).toBe(200_000);
    expect(() => assertItemBudget(triple)).not.toThrow();
    const over = many(100_000, [defined('#ff0000'), defined('#00ff00'), defined('#0000ff')]);
    expect(layerPaintedItemCount(over.canvas, over.layers[0]!)).toBe(300_000);
    expect(() => assertItemBudget(over)).toThrow(new RegExp(`exceeds ${ITEM_BUDGET}`));
    const hidden = many(100_000, [
      defined('#ff0000', { hidden: true }),
      defined('#00ff00', { hidden: true })
    ]);
    expect(layerPaintPolygonsPerItem(hidden.layers[0]!)).toBe(1);
    expect(() => assertItemBudget(hidden)).not.toThrow();
    const singular = parseRecipe(
      layerRecipe({
        layout: { style: 'random', count: 100_000 },
        fill: defined('#ff0000'),
        stroke: defined('#ffffff')
      })
    );
    expect(layerPaintedItemCount(singular.canvas, singular.layers[0]!)).toBe(100_000);

    expect(() =>
      parseRecipe(
        layerRecipe(
          {
            layout: { style: 'tessellate', columns: 450 },
            fills: [defined('#ff0000'), defined('#00ff00')],
            rotate: { basis: 'defined', value: 0 }
          },
          { width: 1000, height: 1000 }
        )
      )
    ).toThrow(/triangles × 2 visible paints/);
  });

  it('copies only the topmost visible stroke into match-stroke', () => {
    const scene = generate(
      parseRecipe(
        layerRecipe({
          layout: { style: 'random', count: 1 },
          fills: [{ basis: 'match-stroke', colors: ['#00ff00', '#0000ff'] }],
          strokes: [defined('#ff0000'), defined('#00ff00'), defined('#0000ff', { hidden: true })]
        })
      ),
      goldenSeed
    );
    expect(scene.items[0]?.paints?.map((paint) => paint.fill ?? paint.stroke)).toEqual([
      '#00ff00',
      '#ff0000',
      '#00ff00'
    ]);
  });

  it('shifts every fill for tone and for a colour field, and leaves strokes alone when they are not targeted', () => {
    const fills = [defined('#c2410c'), defined('#1d4ed8', { opacity: 0.5 })];
    const strokes = [defined('#f8fafc')];
    const toned = generate(
      parseRecipe(
        layerRecipe({
          fills,
          strokes,
          image: { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'fill' },
          tone: {
            when: { match: { type: 'color', color: '#ffffff', tolerance: 0 } },
            mode: 'shift',
            amount: -0.2
          }
        })
      ),
      goldenSeed
    );
    const plain = generate(parseRecipe(layerRecipe({ fills, strokes })), goldenSeed);
    expect(toned.items.slice(0, 3).map((item) => item.paints)).toEqual(
      plain.items.slice(0, 3).map((item) => item.paints)
    );
    const shifted = toned.items[3]!;
    expect(shifted.paints?.[0]?.fill).toBe(applyToneHex('#c2410c', 'shift', -0.2, 0));
    expect(shifted.paints?.[1]?.fill).toBe(applyToneHex('#1d4ed8', 'shift', -0.2, 0));
    expect(shifted.paints?.[2]?.stroke).toBe('#f8fafc');

    const fielded = generate(
      parseRecipe(
        layerRecipe({
          fills,
          strokes,
          fields: [{ type: 'linear', target: 'colour', range: { min: 0.2, max: 0.2 }, angle: 0 }]
        })
      ),
      goldenSeed
    );
    for (const item of fielded.items) {
      expect(item.paints?.[0]?.fill).toBe(applyToneHex('#c2410c', 'shift', 0.2, 0));
      expect(item.paints?.[1]?.fill).toBe(applyToneHex('#1d4ed8', 'shift', 0.2, 0));
      expect(item.paints?.[2]?.stroke).toBe('#f8fafc');
    }
  });

  it('samples a pixel paint in the list at the triangle centre', () => {
    const scene = generate(
      parseRecipe(
        layerRecipe({
          fills: [{ basis: 'pixel' }],
          image: { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'fill' }
        })
      ),
      goldenSeed
    );
    expect(scene.items.map((item) => item.fill)).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
  });

  it('paints a same-colour hairline on the top fill when a tessellation has no visible stroke', () => {
    const scene = generate(
      parseRecipe(
        layerRecipe(
          {
            layout: { style: 'tessellate', columns: 2 },
            fills: [defined('#112233'), defined('#abcdef')],
            rotate: { basis: 'defined', value: 0 }
          },
          { width: 80, height: 80 }
        )
      ),
      goldenSeed
    );
    const top = scene.items[0]?.paints?.[1];
    expect(top?.fill).toBe('#abcdef');
    expect(top?.stroke).toBe('#abcdef');
    expect(top?.lineWidth).toBe(0.5);
    expect(scene.items[0]?.paints?.[0]?.stroke).toBeNull();
    expect(renderSvg(scene)).toContain('stroke-linejoin="round"');
  });
});
