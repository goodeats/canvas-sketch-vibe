import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate, parseRecipe, renderPlotSvg, type Scene, type SceneItem } from '../src/index.js';

const packageRoot = join(import.meta.dirname, '..');
const plotTessellate = join(packageRoot, 'fixtures', 'recipes', 'v1', 'plot-tessellate.json');

function sceneWith(items: SceneItem[]): Scene {
  return {
    sceneVersion: 1,
    engineVersion: '2.5.0',
    schemaVersion: 1,
    seed: 'plot-test',
    canvas: { width: 400, height: 400, background: '#ffffff' },
    items
  };
}

function item(overrides: Partial<SceneItem> & Pick<SceneItem, 'x' | 'y' | 'rotation'>): SceneItem {
  return {
    shape: 'triangle',
    layer: 0,
    size: Math.sqrt(3) * 10,
    fill: '#111111',
    stroke: '#ff0000',
    lineWidth: 1,
    ...overrides
  };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Undirected, deduped segments parsed back out of the rendered plot paths. */
function plotSegments(plot: string): string[] {
  const segments: string[] = [];
  for (const match of plot.matchAll(/<path d="([^"]+)"\/>/g)) {
    const tokens = match[1]!.trim().split(/\s+/);
    let current = '';
    let start = '';
    for (let index = 0; index < tokens.length; ) {
      const command = tokens[index++];
      if (command === 'Z') {
        if (current !== '' && start !== '' && current !== start) segments.push(pairKey(current, start));
        continue;
      }
      const x = tokens[index++];
      const y = tokens[index++];
      const key = `${x},${y}`;
      if (command === 'M') {
        start = key;
        current = key;
      } else if (command === 'L') {
        if (current !== key) segments.push(pairKey(current, key));
        current = key;
      }
    }
  }
  return segments;
}

describe('renderPlotSvg', () => {
  it('dedupes the edge shared by two same-ink triangles', () => {
    // Circumradius 10. An up triangle at y=100 and a down triangle at y=110 share their base edge.
    const scene = sceneWith([item({ x: 100, y: 100, rotation: 0 }), item({ x: 100, y: 110, rotation: 180 })]);

    const segments = plotSegments(renderPlotSvg(scene));
    expect(segments).toHaveLength(5);
    expect(new Set(segments).size).toBe(5);
  });

  it('keeps outlines separate per ink colour and layers them in colour order', () => {
    const scene = sceneWith([
      item({ x: 100, y: 100, rotation: 0, stroke: '#ff0000' }),
      item({ x: 300, y: 100, rotation: 0, stroke: '#0000ff' }),
      item({ x: 200, y: 300, rotation: 0, stroke: null, fill: '#00ff00' })
    ]);

    const plot = renderPlotSvg(scene);
    expect([...plot.matchAll(/inkscape:groupmode="layer"/g)]).toHaveLength(3);
    expect(plot).toContain('inkscape:label="#0000ff"');
    expect(plot).toContain('inkscape:label="#00ff00"');
    expect(plot).toContain('inkscape:label="#ff0000"');
    expect(plot.indexOf('inkscape:label="#0000ff"')).toBeLessThan(plot.indexOf('inkscape:label="#ff0000"'));
    // Outlines only: no filled polygons and no background rectangle.
    expect(plot).not.toContain('<polygon');
    expect(plot).not.toContain('<rect');
  });

  it('is deterministic and matches the shared-edge dedupe fixture golden', async () => {
    const recipe = parseRecipe(JSON.parse(readFileSync(plotTessellate, 'utf8')));
    const scene = generate(recipe, 'golden');
    const plot = renderPlotSvg(scene);

    expect(renderPlotSvg(scene)).toBe(plot);
    const segments = plotSegments(plot);
    expect(segments.length).toBeLessThan(scene.items.length * 3);
    expect(new Set(segments).size).toBe(segments.length);

    await expect(plot).toMatchFileSnapshot(join('__goldens__', 'plot', 'plot-tessellate.svg'));
  });

  it('supports optional physical width and height in inches', () => {
    const scene = sceneWith([item({ x: 200, y: 200, rotation: 0 })]);
    expect(renderPlotSvg(scene, { widthIn: 10, heightIn: 4 })).toContain('width="10in" height="4in"');
    expect(renderPlotSvg(scene, { widthIn: 10 })).toContain('width="10in" height="10in"');
  });

  it('rejects a non-positive tolerance or stroke width', () => {
    const scene = sceneWith([item({ x: 200, y: 200, rotation: 0 })]);
    expect(() => renderPlotSvg(scene, { tolerance: 0 })).toThrow(RangeError);
    expect(() => renderPlotSvg(scene, { strokeWidth: -1 })).toThrow(RangeError);
  });
});
