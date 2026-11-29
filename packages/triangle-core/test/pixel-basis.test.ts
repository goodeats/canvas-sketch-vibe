import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import { artwork } from './artwork.js';
import { quadrant2x2Uri, rgbaPngDataUri } from './png-uri.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';

function pixelRecipe(input: {
  width: number;
  height: number;
  uri: string;
  fit?: 'cover' | 'contain' | 'fill';
  layout?: { style: 'grid'; rows: number; columns: number } | { style: 'random'; count: number };
  fill?: { basis: 'pixel' } | { basis: 'none' } | { basis: 'defined'; color: string };
  stroke?: { basis: 'pixel' } | { basis: 'none' } | { basis: 'defined'; color: string };
  frame?: { x: number; y: number; width: number; height: number; format?: 'percent' | 'pixel' };
}) {
  return parseRecipe({
    schemaVersion: 1,
    canvas: { width: input.width, height: input.height, background: '#101014' },
    layers: [
      {
        ...(input.frame === undefined ? {} : { frame: input.frame }),
        designs: {
          layout: input.layout ?? { style: 'grid', rows: 2, columns: 2 },
          size: { min: 8, max: 8, format: 'pixel' },
          palette: ['#000000'],
          fill: input.fill ?? { basis: 'pixel' },
          stroke: input.stroke ?? { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          image: { source: { type: 'data-uri', uri: input.uri }, fit: input.fit ?? 'fill' }
        }
      }
    ]
  });
}

describe('pixel basis image sampling (engine 1.4.0)', () => {
  it('samples 2×2 fill quadrants at grid corners', () => {
    const recipe = pixelRecipe({ width: 100, height: 100, uri: quadrant2x2Uri, fit: 'fill' });
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    expect(scene.items.map((item) => ({ x: item.x, y: item.y, fill: item.fill }))).toEqual([
      { x: 0, y: 0, fill: '#ff0000' },
      { x: 100, y: 0, fill: '#00ff00' },
      { x: 0, y: 100, fill: '#0000ff' },
      { x: 100, y: 100, fill: '#ffffff' }
    ]);
    expect(generate(recipe, goldenSeed)).toEqual(scene);
  });

  it('cover, contain, and fill map known points on a wide canvas', () => {
    const wide = { width: 200, height: 100, uri: quadrant2x2Uri };

    const filled = generate(pixelRecipe({ ...wide, fit: 'fill' }), goldenSeed);
    expect(filled.items.map((item) => item.fill)).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffffff']);

    const covered = generate(pixelRecipe({ ...wide, fit: 'cover' }), goldenSeed);
    // Cover rect is 200×200 at (0, −50). Canvas y=0 is image v=0.5 (row 0); y=100 is v=1.5 (row 1).
    expect(covered.items.map((item) => item.fill)).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffffff']);

    const contained = generate(pixelRecipe({ ...wide, fit: 'contain' }), goldenSeed);
    // Contain rect is 100×100 at (50, 0). Corners (0,0) and (200,0)/(0,100)/(200,100) sit outside.
    expect(contained.items.map((item) => item.fill)).toEqual([null, null, null, null]);

    const inside = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 200, height: 100, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 4, max: 4, format: 'pixel' },
            palette: ['#000000'],
            fill: { basis: 'pixel' },
            rotate: { basis: 'defined', value: 0 },
            image: { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'contain' }
          }
        }
      ]
    });
    const forced = generate(inside, goldenSeed);
    // Random layout still places one item; sampling of a point inside the letterboxed image is tested below.
    expect(forced.items).toHaveLength(1);

    const sampleInside = generate(
      pixelRecipe({
        ...wide,
        fit: 'contain',
        layout: { style: 'grid', rows: 2, columns: 2 }
      }),
      goldenSeed
    );
    expect(sampleInside.items.every((item) => item.fill === null)).toBe(true);
  });

  it('contain samples interior points and nulls the letterbox', () => {
    const uri = quadrant2x2Uri;
    const recipe = parseRecipe({
      schemaVersion: 1,
      name: 'contain-points',
      canvas: { width: 200, height: 100, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 2, columns: 3 },
            size: { min: 2, max: 2, format: 'pixel' },
            palette: ['#000000'],
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri }, fit: 'contain' }
          }
        }
      ]
    });
    const scene = generate(recipe, 'pts');
    // columns=3 on 200px: x = 0, 100, 200. rows=2: y = 0, 100.
    // contain image occupies x in [50, 150). x=0 and x=200 are outside; x=100 is inside.
    const byX = new Map(scene.items.map((item) => [`${item.x},${item.y}`, item.fill]));
    expect(byX.get('0,0')).toBeNull();
    expect(byX.get('0,100')).toBeNull();
    expect(byX.get('200,0')).toBeNull();
    expect(byX.get('200,100')).toBeNull();
    // x=100 is the image centre (u=1.0 → right column). y=0 is inside; y=100 is on the
    // exclusive far edge of the contain rect, so null.
    expect(byX.get('100,0')).toBe('#00ff00');
    expect(byX.get('100,100')).toBeNull();
  });

  it('alpha below 128 is null and 128 is opaque hex', () => {
    const uri = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 127],
      [0, 255, 0, 128]
    ]);
    const recipe = pixelRecipe({
      width: 100,
      height: 10,
      uri,
      fit: 'fill',
      layout: { style: 'grid', rows: 2, columns: 2 }
    });
    const scene = generate(recipe, goldenSeed);
    expect(scene.items[0]?.fill).toBeNull();
    expect(scene.items[1]?.fill).toBe('#00ff00');
  });

  it('rejects pixel without image, non-PNG URIs, oversized base64, and oversized dimensions', () => {
    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 4, max: 4, format: 'pixel' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' }
            }
          }
        ]
      })
    ).toThrow(RecipeError);

    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 4, max: 4, format: 'pixel' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' },
              image: {
                source: { type: 'data-uri', uri: 'data:image/jpeg;base64,AAAA' },
                fit: 'cover'
              }
            }
          }
        ]
      })
    ).toThrow(/PNG data URI/);

    // Decoded-byte cap (PAT-118): base64 length that decodes to 512 KiB + 1.
    const overDecodedChars = Math.ceil(((512 * 1024 + 1) * 4) / 3);
    const padded = overDecodedChars + ((4 - (overDecodedChars % 4)) % 4);
    const tooLong = `data:image/png;base64,${'A'.repeat(padded)}`;
    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 4, max: 4, format: 'pixel' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' },
              image: { source: { type: 'data-uri', uri: tooLong } }
            }
          }
        ]
      })
    ).toThrow(/512 KiB\) decoded/);

    const huge = new PNG({ width: 1025, height: 1, fill: true });
    huge.data.fill(255);
    const hugeUri = `data:image/png;base64,${PNG.sync.write(huge).toString('base64')}`;
    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 4, max: 4, format: 'pixel' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' },
              image: { source: { type: 'data-uri', uri: hugeUri } }
            }
          }
        ]
      })
    ).toThrow(/1024/);

    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 4, max: 4, format: 'pixel' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' },
              image: { source: { type: 'data-uri', uri: 'data:image/png;base64,notapng==' } }
            }
          }
        ]
      })
    ).toThrow(/could not be decoded|standard base64/);
  });

  it('does not consume fill or stroke streams when sampling pixel', () => {
    const image = { source: { type: 'data-uri' as const, uri: quadrant2x2Uri }, fit: 'fill' as const };
    const base = {
      schemaVersion: 1 as const,
      canvas: { width: 80, height: 80, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random' as const, count: 12 },
            size: { min: 6, max: 10, format: 'pixel' as const },
            palette: ['#ff00ff', '#00ffff'],
            fill: { basis: 'defined' as const, color: '#ff00ff' },
            stroke: { basis: 'palette-random' as const },
            rotate: { basis: 'random' as const },
            image
          }
        }
      ]
    };
    const defined = generate(parseRecipe(base), 'keep');
    const sampled = generate(
      parseRecipe({
        ...base,
        layers: [{ designs: { ...base.layers[0]!.designs, fill: { basis: 'pixel' } } }]
      }),
      'keep'
    );
    expect(
      sampled.items.map(({ x, y, rotation, size, stroke, lineWidth }) => ({
        x,
        y,
        rotation,
        size,
        stroke,
        lineWidth
      }))
    ).toEqual(
      defined.items.map(({ x, y, rotation, size, stroke, lineWidth }) => ({
        x,
        y,
        rotation,
        size,
        stroke,
        lineWidth
      }))
    );
    expect(sampled.items.some((item) => item.fill !== '#ff00ff')).toBe(true);
  });

  it('cover and fill disagree at the same interior point on a tall image', () => {
    const stripes = rgbaPngDataUri(1, 4, [
      [255, 0, 0, 255],
      [0, 255, 0, 255],
      [0, 0, 255, 255],
      [255, 255, 255, 255]
    ]);
    const canvas = { width: 100, height: 100, uri: stripes };
    const filled = generate(pixelRecipe({ ...canvas, fit: 'fill' }), goldenSeed);
    const covered = generate(pixelRecipe({ ...canvas, fit: 'cover' }), goldenSeed);
    const atOrigin = (scene: typeof filled) => scene.items.find((item) => item.x === 0 && item.y === 0)?.fill;
    expect(atOrigin(filled)).toBe('#ff0000');
    expect(atOrigin(covered)).toBe('#00ff00');
  });

  it('samples pixel colour in canvas space when the layout frame is shifted', () => {
    const recipe = pixelRecipe({
      width: 100,
      height: 100,
      uri: quadrant2x2Uri,
      fit: 'fill',
      frame: { x: 50, y: 0, width: 50, height: 100, format: 'percent' }
    });
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.map((item) => ({ x: item.x, y: item.y, fill: item.fill }))).toEqual([
      { x: 50, y: 0, fill: '#00ff00' },
      { x: 100, y: 0, fill: '#00ff00' },
      { x: 50, y: 100, fill: '#ffffff' },
      { x: 100, y: 100, fill: '#ffffff' }
    ]);
  });

  it('pixel stroke with alpha below 128 is none', () => {
    const uri = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 127],
      [0, 255, 0, 128]
    ]);
    const recipe = pixelRecipe({
      width: 100,
      height: 10,
      uri,
      fit: 'fill',
      fill: { basis: 'none' },
      stroke: { basis: 'pixel' },
      layout: { style: 'grid', rows: 2, columns: 2 }
    });
    const scene = generate(recipe, goldenSeed);
    expect(scene.items[0]?.stroke).toBeNull();
    expect(scene.items[0]?.lineWidth).toBe(0);
    expect(scene.items[1]?.stroke).toBe('#00ff00');
    expect(scene.items[1]?.lineWidth).toBeGreaterThan(0);
  });

  it('samples stroke from the same centre as fill', () => {
    const recipe = pixelRecipe({
      width: 100,
      height: 100,
      uri: quadrant2x2Uri,
      fit: 'fill',
      fill: { basis: 'none' },
      stroke: { basis: 'pixel' }
    });
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.map((item) => item.stroke)).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
    expect(scene.items.every((item) => item.fill === null && item.lineWidth > 0)).toBe(true);
  });

  it('engines before 1.4.0 reject pixel and the current engine stamps its own version', () => {
    const recipe = pixelRecipe({ width: 40, height: 40, uri: quadrant2x2Uri });
    expect(() => generate(recipe, goldenSeed, '1.0.0')).toThrow(
      /engine 1\.0\.0 does not support color basis pixel/
    );
    expect(() => generate(recipe, goldenSeed, '1.1.0')).toThrow(
      /engine 1\.1\.0 does not support color basis pixel/
    );
    expect(() => generate(recipe, goldenSeed, '1.2.0')).toThrow(
      /engine 1\.2\.0 does not support color basis pixel/
    );
    expect(() => generate(recipe, goldenSeed, '1.3.0')).toThrow(
      /engine 1\.3\.0 does not support color basis pixel/
    );
    expect(generate(recipe, goldenSeed).engineVersion).toBe(ENGINE_VERSION);
  });

  it('poster mosaic fixtures are non-degenerate and deterministic', async () => {
    for (const name of ['poster-mosaic-grid', 'poster-mosaic-random'] as const) {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const scene = generate(recipe, goldenSeed);
      expect(scene.items.length).toBeGreaterThan(20);
      const fills = new Set(scene.items.map((item) => item.fill));
      expect(fills.size).toBeGreaterThan(4);
      expect(fills.has(null)).toBe(false);
      expect(generate(recipe, goldenSeed)).toEqual(scene);
      expect(generate(recipe, 'other').items).not.toEqual(scene.items);
      const svg = renderSvg(scene);
      expect(svg.match(/<polygon /g)?.length).toBe(scene.items.length);
      const pinned = generate(recipe, goldenSeed, '1.4.0');
      expect(artwork(scene)).toEqual(artwork(pinned));
      expect(renderSvg(pinned)).toBe(svg);
      await expect(`${JSON.stringify(pinned, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
    }
  });
});
