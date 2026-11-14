import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError, renderSvg } from '../src/index.js';
import type { Scene } from '../src/scene.js';

const packageRoot = join(import.meta.dirname, '..');
const cyanOutlines = parseRecipe(
  JSON.parse(readFileSync(join(packageRoot, 'fixtures', 'recipes', 'v1', 'cyan-outlines.json'), 'utf8'))
);
const overlapping = parseRecipe(
  JSON.parse(readFileSync(join(import.meta.dirname, 'recipes', 'overlapping-lines.json'), 'utf8'))
);

const cyan = '#00ffff';
const outlines = ['#ffffff', cyan, '#ff69b4', '#ffff00'];

function pixelAt(svg: string, x: number, y: number): { r: number; g: number; b: number; a: number } {
  const rendered = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } }).render();
  const index = (Math.floor(y) * rendered.width + Math.floor(x)) * 4;
  const pixels = rendered.pixels;
  const r = pixels[index];
  const g = pixels[index + 1];
  const b = pixels[index + 2];
  const a = pixels[index + 3];
  if (r === undefined || g === undefined || b === undefined || a === undefined) {
    throw new Error(`no pixel at ${x},${y}`);
  }
  return { r, g, b, a };
}

describe('fill basis match-stroke', () => {
  it('fills only cyan-outlined triangles among 8000 NW outlines, bound to the sampled stroke', () => {
    const scene = generate(cyanOutlines, 'golden');
    expect(scene.items).toHaveLength(8000);
    const fills = { match: 0, none: 0 };
    for (const item of scene.items) {
      expect(item.rotation).toBe(315);
      expect(item.stroke).toBeTruthy();
      expect(outlines).toContain(item.stroke);
      if (item.stroke?.toLowerCase() === cyan) {
        expect(item.fill).toBe(item.stroke);
        fills.match += 1;
      } else {
        expect(item.fill).toBeNull();
        fills.none += 1;
      }
    }
    expect(fills.match).toBeGreaterThan(0);
    expect(fills.none).toBeGreaterThan(0);
    expect(fills.match + fills.none).toBe(8000);

    const svg = renderSvg(scene);
    expect(svg.match(/fill="#00ffff"/g)?.length).toBe(fills.match);
    expect(svg.match(/fill="none"/g)?.length).toBe(fills.none);
    expect(generate(cyanOutlines, 'golden')).toEqual(scene);
  });

  it('matches resolved hex case-insensitively and uses the stroke string, not a new draw', () => {
    const recipe = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 40, height: 40, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 2, columns: 2 },
            size: { min: 10, max: 10, format: 'pixel' },
            palette: ['#00FFFF', '#FFFFFF'],
            fill: { basis: 'match-stroke', colors: ['#00ffff'] },
            stroke: { basis: 'palette-loop' },
            rotate: { basis: 'defined', value: 0 }
          }
        }
      ]
    });
    const scene = generate(recipe, 'case');
    expect(scene.items.map((item) => item.stroke)).toEqual(['#00FFFF', '#FFFFFF', '#00FFFF', '#FFFFFF']);
    expect(scene.items.map((item) => item.fill)).toEqual(['#00FFFF', null, '#00FFFF', null]);
  });

  it('leaves fill none when stroke is none, and does not accept match-stroke on stroke', () => {
    const unstroked = parseRecipe({
      schemaVersion: 1,
      canvas: { width: 20, height: 20, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 2, columns: 2 },
            size: { min: 8, max: 8, format: 'pixel' },
            palette: [cyan],
            fill: { basis: 'match-stroke', colors: [cyan] },
            stroke: { basis: 'none' }
          }
        }
      ]
    });
    expect(
      generate(unstroked, 'none').items.every((item) => item.fill === null && item.stroke === null)
    ).toBe(true);

    expect(() =>
      parseRecipe({
        schemaVersion: 1,
        canvas: { width: 20, height: 20, background: '#000000' },
        layers: [
          {
            designs: {
              layout: { style: 'grid', rows: 2, columns: 2 },
              size: { min: 8, max: 8, format: 'pixel' },
              palette: [cyan],
              fill: { basis: 'none' },
              stroke: { basis: 'match-stroke', colors: [cyan] }
            }
          }
        ]
      })
    ).toThrow(RecipeError);
  });

  it('keeps unfilled interiors open so overlapping lines show through in SVG and PNG', () => {
    const scene = generate(overlapping, 'overlap');
    expect(scene.items).toHaveLength(4);
    expect(scene.items[0]).toMatchObject({ stroke: cyan, fill: cyan });
    expect(scene.items.slice(1).every((item) => item.fill === null)).toBe(true);

    const svg = renderSvg(scene);
    expect(svg).toContain(`<polygon points="`);
    expect(svg).toContain(`fill="${cyan}"`);
    expect(svg.match(/<polygon[^>]*fill="none"/g)?.length).toBe(3);

    const stacked: Scene = {
      sceneVersion: 1,
      engineVersion: ENGINE_VERSION,
      schemaVersion: 1,
      seed: 'stacked',
      canvas: { width: 80, height: 80, background: '#101018' },
      items: [
        {
          shape: 'triangle',
          layer: 0,
          x: 40,
          y: 44,
          size: 70,
          rotation: 0,
          fill: cyan,
          stroke: cyan,
          lineWidth: 4
        },
        {
          shape: 'triangle',
          layer: 0,
          x: 40,
          y: 44,
          size: 70,
          rotation: 0,
          fill: null,
          stroke: '#ffffff',
          lineWidth: 4
        }
      ]
    };
    const through = pixelAt(renderSvg(stacked), 40, 44);
    expect(through.a).toBeGreaterThan(200);
    expect(through.r).toBeLessThan(40);
    expect(through.g).toBeGreaterThan(200);
    expect(through.b).toBeGreaterThan(200);
  });
});
