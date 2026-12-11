import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate, type SketchImportResult, sketchDocumentToRecipe, validateRecipe } from '../src/index.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const examples = join(repoRoot, 'sketches', 'examples');

function readExample(name: string): unknown {
  return JSON.parse(readFileSync(join(examples, `${name}.json`), 'utf8'));
}

function sketch(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'test-sketch',
    name: 'Test Sketch',
    description: '',
    type: 'triangleField',
    editorMode: 'form',
    script: '',
    params: {
      canvasWidth: 1000,
      canvasHeight: 1000,
      triangleCount: 10,
      layoutStyle: 'random'
    },
    ...overrides
  };
}

function imported(result: SketchImportResult) {
  if (!result.ok) throw new Error(`expected ok, got: ${result.reason}`);
  return result;
}

const codes = (result: SketchImportResult) => [...new Set(result.warnings.map((warning) => warning.code))];

function designsOf(result: SketchImportResult) {
  const [layer] = imported(result).recipe.layers;
  if (!layer) throw new Error('expected the imported recipe to have a layer');
  return layer.designs;
}

describe('sketchDocumentToRecipe: example sketches', () => {
  const files = readdirSync(examples).filter((name) => name.endsWith('.json'));

  it('imports every sketch in sketches/examples as a valid, generatable recipe', () => {
    expect(files).toHaveLength(9);

    for (const file of files) {
      const result = sketchDocumentToRecipe(JSON.parse(readFileSync(join(examples, file), 'utf8')));
      expect(result.ok, `${file}: ${result.ok ? '' : result.reason}`).toBe(true);
      const { recipe } = imported(result);
      const parsed = validateRecipe(recipe).recipe;
      expect(() => generate(parsed, 'seed')).not.toThrow();
    }
  });

  it('warns that a script-mode sketch ignored its script', () => {
    const result = imported(sketchDocumentToRecipe(readExample('scripted-starburst')));
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'dropped-script', path: 'editorMode' })
    );
  });

  it('warns that image layers were not embedded', () => {
    for (const name of ['example-image-mosaic', 'example-image-mosaic-half-frame', 'example-image-stack']) {
      const result = imported(sketchDocumentToRecipe(readExample(name)));
      expect(codes(result), name).toContain('image-layer-not-embedded');
      expect(codes(result), name).toContain('pixel-basis-not-embedded');
    }
  });

  it('warns for each dropped 3D-only param', () => {
    const result = imported(sketchDocumentToRecipe(readExample('triangle-field-v1')));
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'dropped-3d-param', path: 'params.depthMin' })
    );
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'dropped-3d-param', path: 'params.fogFar' })
    );
  });

  it('flattens the background gradient with a warning', () => {
    const result = imported(sketchDocumentToRecipe(readExample('triangle-field-v1')));
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'gradient-background-flattened' })
    );
    expect(result.recipe.canvas.background).toBe('#2c1d53');
  });
});

describe('sketchDocumentToRecipe: palette', () => {
  it('accepts both plain hex arrays and { color, visible } objects', () => {
    const strings = imported(sketchDocumentToRecipe(sketch({ params: { palette: ['#f25f5c', '#70c1b3'] } })));
    expect(designsOf(strings).palette).toEqual(['#f25f5c', '#70c1b3']);

    const objects = imported(
      sketchDocumentToRecipe(
        sketch({
          params: {
            palette: [
              { id: 'a', color: '#ffe066', visible: true },
              { id: 'b', color: '#247ba0', visible: true }
            ]
          }
        })
      )
    );
    expect(designsOf(objects).palette).toEqual(['#ffe066', '#247ba0']);
  });

  it('filters hidden palette entries', () => {
    const result = imported(
      sketchDocumentToRecipe(
        sketch({
          params: {
            palette: [
              { color: '#ffffff', visible: false },
              { color: '#123456', visible: true }
            ]
          }
        })
      )
    );
    expect(designsOf(result).palette).toEqual(['#123456']);
  });

  it('falls back with a warning when no visible valid colors remain', () => {
    const result = imported(sketchDocumentToRecipe(sketch({ params: { palette: [] } })));
    expect(designsOf(result).palette).toEqual(['#ffffff']);
    expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'empty-palette' }));
  });
});

describe('sketchDocumentToRecipe: layout and budget', () => {
  it('clamps triangleCount to the item budget and warns', () => {
    const result = imported(sketchDocumentToRecipe(sketch({ params: { triangleCount: 500_000 } })));
    expect(designsOf(result).layout).toEqual({ style: 'random', count: 200_000 });
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'clamped-triangle-count', path: 'layers[0].triangleCount' })
    );
  });

  it('maps grid layouts to rows and columns', () => {
    const result = imported(
      sketchDocumentToRecipe(
        sketch({ params: { layoutStyle: 'grid', layoutRows: 4, layoutColumns: 5, triangleCount: 20 } })
      )
    );
    expect(designsOf(result).layout).toEqual({ style: 'grid', rows: 4, columns: 5 });
  });

  it('warns and falls back to random for an unsupported layout style', () => {
    const result = imported(
      sketchDocumentToRecipe(sketch({ params: { layoutStyle: 'spiral', triangleCount: 7 } }))
    );
    expect(designsOf(result).layout).toEqual({ style: 'random', count: 7 });
    expect(codes(result)).toContain('unsupported-layout-style');
  });
});

describe('sketchDocumentToRecipe: layers', () => {
  it('lets a layer override win over the shared design row', () => {
    const result = imported(
      sketchDocumentToRecipe(
        sketch({
          params: { sizeMin: 1, sizeMax: 2, sizeFormat: 'percent' },
          designRows: {
            size: [
              { id: 'size-row', visible: true, params: { sizeMin: 9, sizeMax: 10, sizeFormat: 'percent' } }
            ],
            fill: [{ id: 'fill-row', visible: true, params: { fillBasis: 'defined', fillColor: '#112233' } }]
          },
          layers: [
            {
              id: 'layer-0',
              name: 'Layer 1',
              visible: true,
              overrides: {
                layout: false,
                palette: false,
                size: true,
                fill: false,
                stroke: false,
                line: false,
                rotate: false
              },
              params: { sizeMin: 3, sizeMax: 4, sizeFormat: 'percent' }
            }
          ]
        })
      )
    );

    expect(designsOf(result).size).toMatchObject({ min: 3, max: 4 });
    expect(designsOf(result).fill).toEqual({ basis: 'defined', color: '#112233' });
  });

  it('uses a visible design row over flat params', () => {
    const result = imported(
      sketchDocumentToRecipe(
        sketch({
          params: { fillBasis: 'random' },
          designRows: {
            fill: [
              { id: 'hidden', visible: false, params: { fillBasis: 'defined', fillColor: '#ff0000' } },
              { id: 'visible', visible: true, params: { fillBasis: 'defined', fillColor: '#00ff00' } }
            ]
          }
        })
      )
    );
    expect(designsOf(result).fill).toEqual({ basis: 'defined', color: '#00ff00' });
  });

  it('caps at 8 layers and warns for each dropped layer', () => {
    const layers = Array.from({ length: 9 }, (_, index) => ({
      id: `layer-${index}`,
      name: `Layer ${index + 1}`,
      visible: true,
      overrides: {
        layout: false,
        palette: false,
        size: false,
        fill: false,
        stroke: false,
        line: false,
        rotate: false
      },
      params: {}
    }));
    const result = imported(sketchDocumentToRecipe(sketch({ layers })));

    expect(result.recipe.layers).toHaveLength(8);
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'dropped-layer', path: 'layers[8]' })
    );
  });
});

describe('sketchDocumentToRecipe: odd input', () => {
  it('never throws and returns ok: false for unusable documents', () => {
    const badInputs: unknown[] = [
      null,
      undefined,
      [],
      'sketch',
      42,
      {},
      { type: 'triangleField' },
      { type: 'triangleField', params: [] },
      { type: 'triangleField', params: {}, layers: 'nope' },
      { type: 'unknownType', params: {} }
    ];

    for (const input of badInputs) {
      let result: SketchImportResult | undefined;
      expect(() => {
        result = sketchDocumentToRecipe(input);
      }).not.toThrow();
      expect(result?.ok).toBe(false);
      if (result && !result.ok) expect(result.reason.length).toBeGreaterThan(0);
    }
  });

  it('coerces wrong-typed params without throwing', () => {
    const result = sketchDocumentToRecipe(
      sketch({ params: { canvasWidth: 'wide', palette: [1, 2], triangleCount: 'many' } })
    );
    expect(result.ok).toBe(true);
    const recipe = imported(result).recipe;
    expect(recipe.canvas.width).toBe(1080);
    expect(designsOf(result).layout).toEqual({ style: 'random', count: 72 });
  });
});
