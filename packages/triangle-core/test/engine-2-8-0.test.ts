import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { TESSELLATE_SEAM_HAIRLINE_PX } from '../src/engines/v2-8-0.js';
import {
  generate,
  isReleasedEngine,
  layerUsesWeightedPalettes,
  parseRecipe,
  renderSvg
} from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';
import { artwork } from './artwork.js';
import { usesSierpinski } from './layout-helpers.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const reproSeed = 'tess-20261110-e';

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

const reproRecipe = {
  schemaVersion: 1,
  name: 'tess-20261110-e',
  canvas: { width: 1440, height: 3120, background: '#101014' },
  layers: [
    {
      frame: { x: 15, y: 30, width: 70, height: 40 },
      designs: {
        layout: { style: 'tessellate', columns: 14 },
        size: { min: 1, max: 1 },
        palette: ['#f2c14e', '#f78154', '#4d9078', '#5fad56', '#b4436c', '#2e4057'],
        fill: { basis: 'palette-random' },
        stroke: { basis: 'none' }
      }
    }
  ]
};

/** Axis-aligned bounds of every triangle vertex in canvas pixels. */
function triangleBounds(scene: ReturnType<typeof generate>) {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const item of scene.items) {
    const radius = item.size / Math.sqrt(3);
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const angle = ((item.rotation + vertex * 120) * Math.PI) / 180;
      const x = item.x + radius * Math.sin(angle);
      const y = item.y - radius * Math.cos(angle);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, maxX, minY, maxY };
}

function scanNonBackgroundBounds(png: Buffer, backgroundHex: string) {
  const image = PNG.sync.read(png);
  const bg = {
    r: Number.parseInt(backgroundHex.slice(1, 3), 16),
    g: Number.parseInt(backgroundHex.slice(3, 5), 16),
    b: Number.parseInt(backgroundHex.slice(5, 7), 16)
  };
  let minX = image.width;
  let maxX = -1;
  let minY = image.height;
  let maxY = -1;
  let frameCoverage = 0;
  let framePixels = 0;
  const frame = { x: 216, y: 936, width: 1008, height: 1248 };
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
      }
      if (isBg) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    frameCoverageRatio: frameCoverage / framePixels
  };
}

describe('engine 2.8.0 framed tessellate clip (PAT-122)', () => {
  it('remains a released historical engine', () => {
    expect(isReleasedEngine('2.8.0')).toBe(true);
  });

  it('keeps unframed tessellate byte-identical to 2.7.0 including the seam hairline', () => {
    const recipe = parseRecipe(structuredRecipe({ style: 'tessellate', columns: 4 }));
    const previous = generate(recipe, goldenSeed, '2.7.0');
    const current = generate(recipe, goldenSeed, '2.8.0');
    expect(current.engineVersion).toBe('2.8.0');
    expect(artwork(current)).toEqual(artwork(previous));
    expect(
      current.items.every(
        (item) => item.stroke === item.fill && item.lineWidth === TESSELLATE_SEAM_HAIRLINE_PX
      )
    ).toBe(true);
    expect(renderSvg(current)).toBe(renderSvg(previous));
    expect(current.layers).toBeUndefined();
  });

  it('does not change grid, random, or framed non-tessellate layouts vs 2.7.0', () => {
    for (const [layout, frame] of [
      [{ style: 'grid', rows: 3, columns: 4 }, undefined],
      [{ style: 'random', count: 12 }, undefined],
      [
        { style: 'grid', rows: 3, columns: 4 },
        { x: 10, y: 20, width: 50, height: 40 }
      ],
      [
        { style: 'random', count: 8 },
        { x: 5, y: 10, width: 80, height: 60, format: 'percent' }
      ]
    ] as const) {
      const recipe = parseRecipe(structuredRecipe(layout, frame));
      if (usesSierpinski(recipe)) continue;
      const previous = generate(recipe, goldenSeed, '2.7.0');
      const current = generate(recipe, goldenSeed, '2.8.0');
      expect(artwork(current)).toEqual(artwork(previous));
      expect(renderSvg(current)).toBe(renderSvg(previous));
    }
  });

  it('keeps every non-framed-tessellate fixture SVG byte-identical to 2.7.0', () => {
    let checked = 0;
    for (const file of readdirSync(recipesRoot).filter((name) => name.endsWith('.json'))) {
      if (file === 'tessellate-framed.json') continue;
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, file), 'utf8')));
      if (usesSierpinski(recipe)) continue;
      const hasFramedTessellate = recipe.layers.some(
        (layer) => layer.designs.layout.style === 'tessellate' && layer.frame !== undefined
      );
      if (hasFramedTessellate) continue;
      // PAT-124 angle fixtures require engine 2.9.0.
      const hasTessellateAngle = recipe.layers.some(
        (layer) =>
          layer.designs.layout.style === 'tessellate' &&
          'angle' in layer.designs.layout &&
          layer.designs.layout.angle !== undefined
      );
      if (hasTessellateAngle) continue;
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
      const previous = generate(recipe, goldenSeed, '2.7.0');
      const current = generate(recipe, goldenSeed, '2.8.0');
      expect(artwork(current), file).toEqual(artwork(previous));
      expect(renderSvg(current), file).toBe(renderSvg(previous));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('attaches a layer clip rect for framed tessellate and wraps SVG in clipPath', () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'tessellate-framed.json'), 'utf8')));
    const scene = generate(recipe, reproSeed, '2.8.0');
    expect(scene.layers).toHaveLength(1);
    const layer = scene.layers![0]!;
    expect(layer).toMatchObject({ index: 0, name: 'tiles', opacity: 1, blend: 'normal' });
    expect(layer.clip!.x).toBeCloseTo(216, 9);
    expect(layer.clip!.y).toBeCloseTo(936, 9);
    expect(layer.clip!.width).toBeCloseTo(1008, 9);
    expect(layer.clip!.height).toBeCloseTo(1248, 9);
    const svg = renderSvg(scene);
    expect(svg).toContain('clipPath id="layer-0-frame"');
    expect(svg).toContain('<rect x="216" y="936" width="1008" height="1248"/>');
    expect(svg).toContain('clip-path="url(#layer-0-frame)"');
    expect(svg).toContain('stroke-linejoin="round"');
  });

  it('accepts compass N under tessellate as fixed rotation 0', () => {
    const recipe = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 300, height: 200, background: '#101014' },
      layers: [
        {
          designs: {
            layout: { style: 'tessellate', columns: 4 },
            size: { min: 1, max: 1 },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' },
            rotate: { basis: 'defined', value: 'N' }
          }
        }
      ]
    });
    expect(recipe.layers[0]!.designs.rotate).toEqual({ basis: 'defined', value: 'N' });
    const withZero = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 300, height: 200, background: '#101014' },
      layers: [
        {
          designs: {
            layout: { style: 'tessellate', columns: 4 },
            size: { min: 1, max: 1 },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' },
            rotate: { basis: 'defined', value: 0 }
          }
        }
      ]
    });
    expect(artwork(generate(recipe, goldenSeed, '2.8.0'))).toEqual(
      artwork(generate(withZero, goldenSeed, '2.8.0'))
    );
  });

  it('writes 2.8.0 goldens for the framed tessellate fixture', async () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'tessellate-framed.json'), 'utf8')));
    const scene = generate(recipe, goldenSeed, '2.8.0');
    expect(scene.engineVersion).toBe('2.8.0');
    await expect(renderSvg(scene)).toMatchFileSnapshot(
      join('__goldens__', 'v1', 'tessellate-framed.2-8-0.svg')
    );
    await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
      join('__goldens__', 'v1', 'tessellate-framed.2-8-0.scene.json')
    );
  });
});

describe('engine 2.8.0 repro seed tess-20261110-e', () => {
  it('clips tile pixels to the 15/30/70/40% frame on 1440×3120', () => {
    const recipe = parseRecipe(reproRecipe);
    const previous = generate(recipe, reproSeed, '2.7.0');
    const current = generate(recipe, reproSeed, '2.8.0');
    const frame = { x: 216, y: 936, width: 1008, height: 1248 };

    const beforeGeom = triangleBounds(previous);
    expect(beforeGeom.minX).toBeLessThan(frame.x);
    expect(beforeGeom.maxX).toBeGreaterThan(frame.x + frame.width);
    expect(beforeGeom.maxY).toBeGreaterThan(frame.y + frame.height);

    // Scene geometry still overhangs (clip is SVG-only); raster must stay inside.
    const afterGeom = triangleBounds(current);
    expect(afterGeom).toEqual(beforeGeom);

    const beforePng = renderPng(renderSvg(previous));
    const afterPng = renderPng(renderSvg(current));
    const beforePixels = scanNonBackgroundBounds(beforePng, '#101014');
    const afterPixels = scanNonBackgroundBounds(afterPng, '#101014');

    expect(beforePixels.minX).toBeLessThan(frame.x);
    expect(beforePixels.maxX).toBeGreaterThan(frame.x + frame.width - 1);
    expect(beforePixels.maxY).toBeGreaterThan(frame.y + frame.height - 1);

    expect(afterPixels.minX).toBeGreaterThanOrEqual(frame.x);
    expect(afterPixels.maxX).toBeLessThan(frame.x + frame.width);
    expect(afterPixels.minY).toBeGreaterThanOrEqual(frame.y);
    expect(afterPixels.maxY).toBeLessThan(frame.y + frame.height);
    expect(afterPixels.frameCoverageRatio).toBeGreaterThan(0.99);

    // Hairline still present on stroke-less tiles.
    expect(current.items.every((item) => item.stroke === item.fill && item.lineWidth === 0.5)).toBe(true);
  });
});
