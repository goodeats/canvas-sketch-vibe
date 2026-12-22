import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { fbmNoise2D, hashFieldSeed, valueNoise2D } from '../src/fields/index.js';
import {
  assertFieldsForEngine,
  createFieldEvaluator,
  ENGINE_VERSION,
  engineSupportsFields,
  evaluateField,
  type FieldDesign,
  generate,
  parseRecipe,
  RecipeError,
  renderSvg
} from '../src/index.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');

function recipe(fields?: unknown[]): Record<string, unknown> {
  return {
    schemaVersion: 1,
    canvas: { width: 100, height: 100, background: '#101014' },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff'],
          fill: { basis: 'none' },
          stroke: { basis: 'defined', color: '#ffffff' },
          rotate: { basis: 'defined', value: 0 },
          ...(fields === undefined ? {} : { fields })
        }
      }
    ]
  };
}

function issueText(input: unknown): string {
  try {
    parseRecipe(input);
    return '';
  } catch (error) {
    return error instanceof RecipeError ? error.message : String(error);
  }
}

function parsedFields(input: unknown[]): FieldDesign[] {
  const parsed = parseRecipe(recipe(input));
  const fields = parsed.layers[0]?.designs.fields;
  if (fields === undefined) throw new Error('expected parsed fields');
  return fields;
}

function fieldAt(fields: FieldDesign[], index: number): FieldDesign {
  const field = fields[index];
  if (field === undefined) throw new Error(`missing field at ${index}`);
  return field;
}

function expectInRange(field: FieldDesign, value: number): void {
  expect(Number.isFinite(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(field.range.min);
  expect(value).toBeLessThanOrEqual(field.range.max);
}

describe('designs.fields grammar (engine 2.5.0)', () => {
  it('parses every field type with its type-specific params', () => {
    const fields = parsedFields([
      { type: 'noise', target: 'size', range: { min: 0.5, max: 1.5 }, scale: 2, octaves: 3 },
      { type: 'radial', target: 'rotation', range: { min: -180, max: 180 }, centre: { x: 0.25, y: 0.75 } },
      { type: 'linear', target: 'colour', range: { min: 0, max: 1 }, angle: 90 },
      { type: 'wave', target: 'density', range: { min: 0.2, max: 0.8 }, angle: 45, frequency: 3, phase: 0.25 }
    ]);

    expect(fields.map((field) => field.type)).toEqual(['noise', 'radial', 'linear', 'wave']);
    expect(fields.map((field) => field.target)).toEqual(['size', 'rotation', 'colour', 'density']);
    expect(fields[0]).toMatchObject({ scale: 2, octaves: 3 });
    expect(fields[1]).toMatchObject({ centre: { x: 0.25, y: 0.75 } });
    expect(fields[2]).toMatchObject({ angle: 90 });
    expect(fields[3]).toMatchObject({ frequency: 3, phase: 0.25 });
  });

  it('defaults the radial centre to the canvas middle and wave frequency/phase to a single cycle', () => {
    const fields = parsedFields([
      { type: 'radial', target: 'size', range: { min: 0, max: 1 } },
      { type: 'wave', target: 'rotation', range: { min: 0, max: 1 }, angle: 0 }
    ]);
    const radial = fieldAt(fields, 0);
    const wave = fieldAt(fields, 1);

    expect(radial).toMatchObject({ centre: { x: 0.5, y: 0.5 } });
    expect(wave).toMatchObject({ frequency: 1, phase: 0 });
  });

  it('leaves recipes without fields unchanged', () => {
    const greenField = JSON.parse(readFileSync(join(recipesRoot, 'green-field.json'), 'utf8'));
    const parsed = parseRecipe(greenField);
    expect(parsed.layers[0]?.designs.fields).toBeUndefined();
    expect(generate(parsed, 'golden', '1.0.0').items.length).toBeGreaterThan(0);
  });

  it('rejects a range whose max is below its min', () => {
    expect(
      issueText(recipe([{ type: 'linear', target: 'size', range: { min: 2, max: 1 }, angle: 0 }]))
    ).toMatch(/max must be >= min/);
  });

  it('rejects unknown types, targets, and extra params', () => {
    expect(issueText(recipe([{ type: 'swirl', target: 'size', range: { min: 0, max: 1 } }]))).toMatch(
      /type|swirl/
    );
    expect(
      issueText(recipe([{ type: 'linear', target: 'opacity', range: { min: 0, max: 1 }, angle: 0 }]))
    ).toMatch(/target|opacity/);
    expect(
      issueText(recipe([{ type: 'linear', target: 'size', range: { min: 0, max: 1 }, angle: 0, wobble: 2 }]))
    ).toMatch(/wobble|unrecognized/i);
  });

  it('rejects non-finite and out-of-bounds numbers', () => {
    expect(
      issueText(
        recipe([
          { type: 'linear', target: 'size', range: { min: 0, max: Number.POSITIVE_INFINITY }, angle: 0 }
        ])
      )
    ).toMatch(/finite|number/i);
    expect(
      issueText(recipe([{ type: 'noise', target: 'size', range: { min: 0, max: 1 }, scale: 0, octaves: 1 }]))
    ).toMatch(/scale|greater than 0/i);
    expect(
      issueText(recipe([{ type: 'noise', target: 'size', range: { min: 0, max: 1 }, scale: 1, octaves: 9 }]))
    ).toMatch(/octaves|less than or equal to 8/i);
    expect(
      issueText(
        recipe([{ type: 'radial', target: 'size', range: { min: 0, max: 1 }, centre: { x: 1.1, y: 0.5 } }])
      )
    ).toMatch(/centre|less than or equal to 1/i);
    expect(
      issueText(
        recipe([
          { type: 'wave', target: 'size', range: { min: 0, max: 1 }, angle: 0, frequency: 0, phase: 0 }
        ])
      )
    ).toMatch(/frequency|greater than 0/i);
    expect(
      issueText(
        recipe([
          { type: 'wave', target: 'size', range: { min: 0, max: 1 }, angle: 0, frequency: 1, phase: 2 }
        ])
      )
    ).toMatch(/phase|less than or equal to 1/i);
  });

  it('rejects an empty list and duplicate targets', () => {
    expect(issueText(recipe([]))).toMatch(/at least 1|too small/i);
    expect(
      issueText(
        recipe([
          { type: 'linear', target: 'size', range: { min: 0, max: 1 }, angle: 0 },
          { type: 'radial', target: 'size', range: { min: 0, max: 1 } }
        ])
      )
    ).toMatch(/field targets must be unique/);
  });
});

describe('designs.fields engine pin gate', () => {
  const fieldsRecipe = recipe([
    { type: 'noise', target: 'size', range: { min: 0.5, max: 1.5 }, scale: 2, octaves: 2 }
  ]);

  it('rejects fields on every released pin before 2.5.0', () => {
    const parsed = parseRecipe(fieldsRecipe);
    for (const pin of ['1.0.0', '1.7.0', '2.0.0', '2.1.0', '2.2.0', '2.3.0', '2.4.0']) {
      expect(() => generate(parsed, 'golden', pin)).toThrow(/requires engine 2\.5\.0/);
    }
  });

  it('names the field path and the current pin in the error', () => {
    const parsed = parseRecipe(fieldsRecipe);
    try {
      generate(parsed, 'golden', '2.4.0');
      throw new Error('expected a RecipeError');
    } catch (error) {
      expect(error).toBeInstanceOf(RecipeError);
      const recipeError = error as RecipeError;
      expect(recipeError.message).toContain('requires engine 2.5.0');
      expect(recipeError.message).toContain('2.4.0');
      expect(recipeError.issues[0]?.path).toEqual(['layers', 0, 'designs', 'fields']);
    }
  });

  it('gates pins before 2.5.0 in shared validation', () => {
    const parsed = parseRecipe(fieldsRecipe);
    expect(engineSupportsFields('2.4.0')).toBe(false);
    expect(engineSupportsFields('2.5.0')).toBe(true);
    expect(() => assertFieldsForEngine(parsed, '2.4.0')).toThrow(/requires engine 2\.5\.0/);
    expect(() => assertFieldsForEngine(parsed, '2.5.0')).not.toThrow();
  });

  it('lets the current engine pin accept fields', () => {
    expect(engineSupportsFields(ENGINE_VERSION)).toBe(true);
    expect(() => generate(parseRecipe(fieldsRecipe), 'golden')).not.toThrow();
  });
});

describe('field evaluator', () => {
  const fields = parsedFields([
    { type: 'noise', target: 'size', range: { min: 10, max: 20 }, scale: 3, octaves: 4 },
    { type: 'radial', target: 'rotation', range: { min: -180, max: 180 } },
    { type: 'linear', target: 'colour', range: { min: 0, max: 1 }, angle: 180 },
    { type: 'wave', target: 'density', range: { min: 0, max: 1 }, angle: 90 }
  ]);
  const noise = fieldAt(fields, 0);
  const radial = fieldAt(fields, 1);
  const linear = fieldAt(fields, 2);
  const wave = fieldAt(fields, 3);

  const points = [
    [0, 0],
    [0.5, 0.5],
    [1, 1],
    [0.25, 0.75],
    [-0.5, 1.5]
  ] as const;

  it('returns values inside the field range for every type, point, and seed', () => {
    for (const field of [noise, radial, linear, wave]) {
      for (const [x, y] of points) {
        for (const seed of ['', 'golden', 'another-seed']) {
          expectInRange(field, evaluateField(field, x, y, seed));
        }
      }
    }
  });

  it('is deterministic for the same field, point, and seed', () => {
    for (const field of [noise, radial, linear, wave]) {
      expect(evaluateField(field, 0.31, 0.72, 'same')).toBe(evaluateField(field, 0.31, 0.72, 'same'));
    }
    expect(createFieldEvaluator(noise, 'same')(0.31, 0.72)).toBe(evaluateField(noise, 0.31, 0.72, 'same'));
  });

  it('makes noise seed-dependent but leaves the geometric fields seed-independent', () => {
    expect(evaluateField(noise, 0.31, 0.72, 'one')).not.toBe(evaluateField(noise, 0.31, 0.72, 'two'));
    for (const field of [radial, linear, wave]) {
      expect(evaluateField(field, 0.31, 0.72, 'one')).toBe(evaluateField(field, 0.31, 0.72, 'two'));
    }
  });

  it('ramps linear fields along the angle: 0 upward, 90 left to right, 180 downward', () => {
    const upwardFields = parsedFields([
      { type: 'linear', target: 'size', range: { min: 0, max: 1 }, angle: 0 }
    ]);
    const upward = fieldAt(upwardFields, 0);
    expect(evaluateField(upward, 0.5, 0)).toBeCloseTo(1, 12);
    expect(evaluateField(upward, 0.5, 1)).toBeCloseTo(0, 12);

    const rightwardFields = parsedFields([
      { type: 'linear', target: 'size', range: { min: 0, max: 1 }, angle: 90 }
    ]);
    const rightward = fieldAt(rightwardFields, 0);
    expect(evaluateField(rightward, 0, 0.5)).toBeCloseTo(0, 12);
    expect(evaluateField(rightward, 1, 0.5)).toBeCloseTo(1, 12);

    expect(evaluateField(linear, 0.5, 0)).toBeCloseTo(0, 12);
    expect(evaluateField(linear, 0.5, 1)).toBeCloseTo(1, 12);
  });

  it('puts radial fields at their max at the farthest corner and min at the centre', () => {
    expect(evaluateField(radial, 0.5, 0.5)).toBeCloseTo(radial.range.min, 12);
    expect(evaluateField(radial, 0, 0)).toBeCloseTo(radial.range.max, 12);
    expect(evaluateField(radial, 1, 1)).toBeCloseTo(radial.range.max, 12);
  });

  it('samples one full wave across the linear span', () => {
    expect(evaluateField(wave, 0, 0.5)).toBeCloseTo(0.5, 12);
    expect(evaluateField(wave, 0.25, 0.5)).toBeCloseTo(1, 12);
    expect(evaluateField(wave, 0.5, 0.5)).toBeCloseTo(0.5, 12);
    expect(evaluateField(wave, 0.75, 0.5)).toBeCloseTo(0, 12);
  });

  it('keeps value noise and fBm in [0, 1] and stable for a seed', () => {
    const seed = hashFieldSeed('golden');
    expect(hashFieldSeed('golden')).toBe(seed);
    expect(hashFieldSeed('golden')).not.toBe(hashFieldSeed('other'));
    for (const [x, y] of points) {
      const noiseValue = valueNoise2D(seed, x * 3, y * 3);
      const fractal = fbmNoise2D(seed, x * 3, y * 3, 4);
      expect(noiseValue).toBeGreaterThanOrEqual(0);
      expect(noiseValue).toBeLessThanOrEqual(1);
      expect(fractal).toBeGreaterThanOrEqual(0);
      expect(fractal).toBeLessThanOrEqual(1);
    }
  });
});

describe('field fixture goldens', () => {
  const goldenSeed = 'golden';
  const cases = [
    { name: 'fields-noise-size', types: ['noise'], targets: ['size'] },
    { name: 'fields-radial-rotation', types: ['radial'], targets: ['rotation'] },
    { name: 'fields-linear-colour', types: ['linear'], targets: ['colour'] },
    { name: 'fields-wave-density', types: ['wave'], targets: ['density'] },
    {
      name: 'fields-flow-gradient',
      types: ['noise', 'wave', 'linear', 'radial'],
      targets: ['size', 'rotation', 'colour', 'density']
    }
  ] as const;

  for (const { name, types, targets } of cases) {
    it(`${name}: scene JSON, SVG, and PNG for seed golden`, async () => {
      const parsed = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      const fields = parsed.layers[0]?.designs.fields;
      if (fields === undefined) throw new Error(`expected parsed fields for ${name}`);
      expect(fields.map((field) => field.type)).toEqual(expect.arrayContaining([...types]));
      expect(fields.map((field) => field.target)).toEqual(expect.arrayContaining([...targets]));

      const scene = generate(parsed, goldenSeed, '2.5.0');
      expect(scene.engineVersion).toBe('2.5.0');
      expect(scene.items.length).toBeGreaterThan(0);
      expect(() => generate(parsed, goldenSeed, '2.4.0')).toThrow(/requires engine 2\.5\.0/);

      const current = generate(parsed, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(current.items).toEqual(scene.items);
      expect(renderSvg(current)).toBe(renderSvg(scene));

      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      const svg = renderSvg(scene);
      await expect(svg).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
      const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } })
        .render()
        .asPng();
      await expect(png).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.png`));
    });
  }
});
