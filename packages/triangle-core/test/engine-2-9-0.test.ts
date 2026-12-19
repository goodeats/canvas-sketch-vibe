import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { TESSELLATE_SEAM_HAIRLINE_PX } from '../src/engines/v2-9-0.js';
import {
  ENGINE_VERSION,
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  RecipeError,
  renderSvg,
  tessellateAngleDegrees
} from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

function structuredRecipe(layout: Record<string, unknown>, frame?: Record<string, unknown>) {
  return {
    schemaVersion: 1,
    canvas: { width: 300, height: 200, background: '#101014' },
    layers: [
      {
        ...(frame === undefined ? {} : { frame }),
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

function sharedVertexCount(
  a: { x: number; y: number; size: number; rotation: number },
  b: { x: number; y: number; size: number; rotation: number }
): number {
  const verts = (item: typeof a) => {
    const radius = item.size / Math.sqrt(3);
    return [0, 1, 2].map((vertex) => {
      const angle = ((item.rotation + vertex * 120) * Math.PI) / 180;
      return [item.x + radius * Math.sin(angle), item.y - radius * Math.cos(angle)] as const;
    });
  };
  const near = ([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]) =>
    Math.abs(ax - bx) <= 1e-6 && Math.abs(ay - by) <= 1e-6;
  return verts(a).filter((va) => verts(b).some((vb) => near(va, vb))).length;
}

function scanFrameCoverage(
  png: Buffer,
  backgroundHex: string,
  frame: {
    x: number;
    y: number;
    width: number;
    height: number;
  }
) {
  const image = PNG.sync.read(png);
  const bg = {
    r: Number.parseInt(backgroundHex.slice(1, 3), 16),
    g: Number.parseInt(backgroundHex.slice(3, 5), 16),
    b: Number.parseInt(backgroundHex.slice(5, 7), 16)
  };
  let frameCoverage = 0;
  let framePixels = 0;
  let outsideFramePaint = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const i = (image.width * y + x) << 2;
      const r = image.data[i]!;
      const g = image.data[i + 1]!;
      const b = image.data[i + 2]!;
      const isBg = r === bg.r && g === bg.g && b === bg.b;
      const inFrame = x >= frame.x && x < frame.x + frame.width && y >= frame.y && y < frame.y + frame.height;
      if (inFrame) {
        framePixels += 1;
        if (!isBg) frameCoverage += 1;
      } else if (!isBg) {
        outsideFramePaint += 1;
      }
    }
  }
  return {
    frameCoverageRatio: frameCoverage / framePixels,
    outsideFramePaint
  };
}

describe('engine 2.9.0 rotatable tessellate (PAT-124)', () => {
  it('is the current released engine', () => {
    expect(ENGINE_VERSION).toBe('2.15.0');
    expect(isReleasedEngine('2.9.0')).toBe(true);
  });

  it('keeps omitted-angle tessellate byte-identical to 2.8.0 including the seam hairline', () => {
    const recipe = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4 }));
    const previous = generate(recipe, goldenSeed, '2.8.0');
    const current = generate(recipe, goldenSeed, '2.9.0');
    expect(current.engineVersion).toBe('2.9.0');
    expect(artwork(current)).toEqual(artwork(previous));
    expect(
      current.items.every(
        (item) => item.stroke === item.fill && item.lineWidth === TESSELLATE_SEAM_HAIRLINE_PX
      )
    ).toBe(true);
    expect(renderSvg(current)).toBe(renderSvg(previous));
  });

  it('treats explicit angle 0 and compass N like the omitted-angle lattice', () => {
    const plain = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4 }));
    const zero = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4, angle: 0 }));
    const north = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4, angle: 'N' }));
    const base = artwork(generate(plain, goldenSeed, '2.9.0'));
    expect(artwork(generate(zero, goldenSeed, '2.9.0'))).toEqual(base);
    expect(artwork(generate(north, goldenSeed, '2.9.0'))).toEqual(base);
    expect(tessellateAngleDegrees('N')).toBe(0);
    expect(tessellateAngleDegrees('NE')).toBe(45);
  });

  it('does not change grid, random, or framed non-tessellate layouts vs 2.8.0', () => {
    for (const [layout, frame] of [
      [{ style: 'grid', rows: 3, columns: 4 }, undefined],
      [{ style: 'random', count: 12 }, undefined],
      [
        { style: 'grid', rows: 3, columns: 4 },
        { x: 10, y: 20, width: 50, height: 40 }
      ]
    ] as const) {
      const recipe = parseRecipe(structuredRecipe(layout, frame));
      if (usesSierpinski(recipe)) continue;
      const previous = generate(recipe, goldenSeed, '2.8.0');
      const current = generate(recipe, goldenSeed, '2.9.0');
      expect(artwork(current)).toEqual(artwork(previous));
      expect(renderSvg(current)).toBe(renderSvg(previous));
    }
  });

  it('keeps every fixture without tessellate angle byte-identical to 2.8.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      const hasAngle = recipe.layers.some(
        (layer) =>
          layer.designs.layout.style === 'tessellate' &&
          'angle' in layer.designs.layout &&
          layer.designs.layout.angle !== undefined
      );
      if (hasAngle) continue;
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
      const previous = generate(recipe, goldenSeed, '2.8.0');
      const current = generate(recipe, goldenSeed, '2.9.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('rejects tessellate angle on older engine pins', () => {
    const recipe = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4, angle: 45 }));
    expect(() => generate(recipe, goldenSeed, '2.8.0')).toThrow(RecipeError);
    expect(() => generate(recipe, goldenSeed, '2.8.0')).toThrow(/tessellate angle/);
  });

  it('rotates the NE lattice so neighbours still share edges and tiles use the seam hairline', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'tessellate-angle-ne.json'), 'utf8'))
    );
    const scene = generate(recipe, goldenSeed, '2.9.0');
    expect(scene.engineVersion).toBe('2.9.0');
    expect(scene.items.length).toBeGreaterThan(20);
    expect(scene.items.every((item) => item.rotation % 45 === 0)).toBe(true);
    expect(
      scene.items.every((item) => item.stroke === item.fill && item.lineWidth === TESSELLATE_SEAM_HAIRLINE_PX)
    ).toBe(true);
    // At least one pair of neighbours shares an edge (two vertices).
    let shared = 0;
    for (let i = 0; i < scene.items.length; i += 1) {
      for (let j = i + 1; j < Math.min(scene.items.length, i + 12); j += 1) {
        if (sharedVertexCount(scene.items[i]!, scene.items[j]!) === 2) shared += 1;
      }
    }
    expect(shared).toBeGreaterThan(10);
    expect(scene.layers?.[0]?.clip).toMatchObject({
      x: 60,
      y: 60,
      width: 480,
      height: 480
    });
    expect(renderSvg(scene)).toContain('clipPath id="layer-0-frame"');
  });

  it('fills a framed NE tessellation without painting outside the frame', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'tessellate-angle-ne.json'), 'utf8'))
    );
    const scene = generate(recipe, goldenSeed, '2.9.0');
    const png = renderPng(renderSvg(scene));
    const coverage = scanFrameCoverage(png, '#101014', { x: 60, y: 60, width: 480, height: 480 });
    expect(coverage.outsideFramePaint).toBe(0);
    expect(coverage.frameCoverageRatio).toBeGreaterThan(0.97);
  });

  it('writes 2.9.0 goldens for 0°, NE, and 17° tessellate fixtures', async () => {
    for (const name of ['tessellate-angle-0', 'tessellate-angle-ne', 'tessellate-angle-17'] as const) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      const scene = generate(recipe, goldenSeed, '2.9.0');
      expect(scene.engineVersion).toBe('2.9.0');
      await expect(renderSvg(scene)).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.2-9-0.svg`));
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.2-9-0.scene.json`)
      );
    }
  });
});
