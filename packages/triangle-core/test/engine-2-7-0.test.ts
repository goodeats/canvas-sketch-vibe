import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TESSELLATE_SEAM_HAIRLINE_PX } from '../src/engines/v2-7-0.js';
import {
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderSvg
} from '../src/index.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

function structuredRecipe(layout: Record<string, unknown>) {
  return {
    schemaVersion: 1,
    canvas: { width: 300, height: 200, background: '#101014' },
    layers: [
      {
        designs: {
          layout,
          size: { min: 2, max: 6, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff', '#ff3b5c', '#06d6a0'],
          fill: { basis: 'palette-random' },
          stroke: { basis: 'none' }
        }
      }
    ]
  };
}

describe('engine 2.7.0 tessellate seam hairline (PAT-121)', () => {
  it('remains a released engine after 2.8.0', () => {
    expect(isReleasedEngine('2.7.0')).toBe(true);
  });

  it('adds a same-colour hairline on stroke-less tessellate tiles without shrinking size', () => {
    const recipe = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4 }));
    const previous = generate(recipe, goldenSeed, '2.6.0');
    const current = generate(recipe, goldenSeed, '2.7.0');
    expect(current.engineVersion).toBe('2.7.0');
    expect(current.items.length).toBe(previous.items.length);
    expect(current.items.every((item) => item.size === previous.items[0]!.size)).toBe(true);
    for (let i = 0; i < current.items.length; i += 1) {
      const item = current.items[i]!;
      const prior = previous.items[i]!;
      expect(item.fill).toBe(prior.fill);
      expect(prior.stroke).toBeNull();
      expect(item.stroke).toBe(item.fill);
      expect(item.lineWidth).toBe(TESSELLATE_SEAM_HAIRLINE_PX);
      expect(item.x).toBe(prior.x);
      expect(item.y).toBe(prior.y);
      expect(item.size).toBe(prior.size);
      expect(item.rotation).toBe(prior.rotation);
    }
    expect(renderSvg(current)).toContain('stroke-linejoin="round"');
    expect(renderSvg(current)).toContain(`stroke-width="${TESSELLATE_SEAM_HAIRLINE_PX}"`);
  });

  it('leaves a user-set tessellate stroke and stroke-fit size unchanged vs 2.6.0', () => {
    const grout = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'tessellate-grout.json'), 'utf8')));
    const previous = generate(grout, goldenSeed, '2.6.0');
    const current = generate(grout, goldenSeed, '2.7.0');
    expect(artwork(current)).toEqual(artwork(previous));
    expect(renderSvg(current)).toBe(renderSvg(previous));
    expect(current.items.every((item) => item.stroke === '#1b1b1f' && item.lineWidth > 0.5)).toBe(true);
  });

  it('does not change grid or random layouts vs 2.6.0', () => {
    for (const layout of [
      { style: 'grid', rows: 3, columns: 4 },
      { style: 'random', count: 12 }
    ] as const) {
      const recipe = parseRecipe(structuredRecipe(layout));
      if (usesSierpinski(recipe)) continue;
      const previous = generate(recipe, goldenSeed, '2.6.0');
      const current = generate(recipe, goldenSeed, '2.7.0');
      expect(artwork(current)).toEqual(artwork(previous));
      expect(renderSvg(current)).toBe(renderSvg(previous));
    }
  });

  it('keeps every non-tessellate fixture byte-identical to 2.6.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const input = JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')) as {
        layers?: Array<{ designs?: { layout?: { style?: string } } }>;
      };
      const hasTessellate = (input.layers ?? []).some(
        (layer) => layer.designs?.layout?.style === 'tessellate'
      );
      if (hasTessellate) continue;
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      // PAT-251 layer transform.rotate fixtures require engine 2.10.0.
      if (recipe.layers.some((layer) => layer.transform?.rotate !== undefined)) continue;
      // PAT-262 paint-list fixtures require engine 2.11.0.
      if (
        recipe.layers.some(
          (layer) =>
            layer.designs.fills !== undefined ||
            layer.designs.strokes !== undefined ||
            layer.designs.layouts !== undefined ||
            layer.designs.sizes !== undefined ||
            layer.designs.palettes !== undefined ||
            layer.designs.rotates !== undefined ||
            layer.designs.lines !== undefined ||
            layer.designs.tones !== undefined ||
            layer.designs.placements !== undefined ||
            layer.designs.images !== undefined ||
            layerUsesWeightedPalettes(layer)
        )
      ) {
        continue;
      }
      const previous = generate(recipe, goldenSeed, '2.6.0');
      const current = generate(recipe, goldenSeed, '2.7.0');
      expect({ ...current, engineVersion: '2.6.0' }, file).toEqual(previous);
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('writes current-engine goldens for stroke-less tessellate fixtures', async () => {
    for (const name of [
      'tessellate-palette-random',
      'tessellate-palette-loop',
      'tessellate-jitter'
    ] as const) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      const scene = generate(recipe, goldenSeed, '2.7.0');
      expect(scene.engineVersion).toBe('2.7.0');
      expect(scene.items.every((item) => item.stroke === item.fill && item.lineWidth === 0.5)).toBe(true);
      await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.2-7-0.svg`));
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.2-7-0.scene.json`)
      );
    }
  });

  it('keeps the frozen 2.6.0 tessellate-jitter SVG golden', async () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'tessellate-jitter.json'), 'utf8')));
    const scene = generate(recipe, goldenSeed, '2.6.0');
    expect(scene.engineVersion).toBe('2.6.0');
    await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', 'tessellate-jitter.svg'));
  });
});

describe('engine 2.7.0 repro seed tess-20261110-a', () => {
  it('covers same-colour shared edges with the hairline on a 32-column palette-random tiling', () => {
    const recipe = parseRecipe({
      schemaVersion: 1,
      name: 'tess-20261110-a',
      canvas: { width: 1200, height: 800, background: '#101014' },
      layers: [
        {
          designs: {
            layout: { style: 'tessellate', columns: 32 },
            size: { min: 1, max: 1 },
            palette: ['#f2c14e', '#f78154', '#4d9078', '#5fad56', '#b4436c', '#2e4057'],
            fill: { basis: 'palette-random' },
            stroke: { basis: 'none' }
          }
        }
      ]
    });
    const previous = generate(recipe, 'tess-20261110-a', '2.6.0');
    const current = generate(recipe, 'tess-20261110-a', '2.7.0');
    expect(previous.items.every((item) => item.stroke === null)).toBe(true);
    expect(current.items.every((item) => item.stroke === item.fill && item.lineWidth === 0.5)).toBe(true);
    expect(current.items.map((item) => item.size)).toEqual(previous.items.map((item) => item.size));
  });
});
