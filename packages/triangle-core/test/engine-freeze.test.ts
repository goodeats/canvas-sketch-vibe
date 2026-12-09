import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStream as createStreamV1_0_0, hashSeed as hashSeedV1_0_0 } from '../src/engines/rng-v1-0-0.js';
import { createStream as createStreamV1_1_0, hashSeed as hashSeedV1_1_0 } from '../src/engines/rng-v1-1-0.js';
import { createStream as createStreamV1_2_0, hashSeed as hashSeedV1_2_0 } from '../src/engines/rng-v1-2-0.js';
import { createStream as createStreamV1_3_0, hashSeed as hashSeedV1_3_0 } from '../src/engines/rng-v1-3-0.js';
import { createStream as createStreamV1_4_0, hashSeed as hashSeedV1_4_0 } from '../src/engines/rng-v1-4-0.js';
import { createStream as createStreamV1_5_0, hashSeed as hashSeedV1_5_0 } from '../src/engines/rng-v1-5-0.js';
import { createStream as createStreamV1_6_0, hashSeed as hashSeedV1_6_0 } from '../src/engines/rng-v1-6-0.js';
import { createStream as createStreamV1_7_0, hashSeed as hashSeedV1_7_0 } from '../src/engines/rng-v1-7-0.js';
import { createStream as createStreamV2_0_0, hashSeed as hashSeedV2_0_0 } from '../src/engines/rng-v2-0-0.js';
import { createStream as createStreamV2_1_0, hashSeed as hashSeedV2_1_0 } from '../src/engines/rng-v2-1-0.js';
import { createStream as createStreamV2_2_0, hashSeed as hashSeedV2_2_0 } from '../src/engines/rng-v2-2-0.js';
import { createStream as createStreamV2_3_0, hashSeed as hashSeedV2_3_0 } from '../src/engines/rng-v2-3-0.js';
import { createStream as createStreamV2_4_0, hashSeed as hashSeedV2_4_0 } from '../src/engines/rng-v2-4-0.js';
import { createStream as createStreamV2_5_0, hashSeed as hashSeedV2_5_0 } from '../src/engines/rng-v2-5-0.js';
import { createStream as createStreamV2_6_0, hashSeed as hashSeedV2_6_0 } from '../src/engines/rng-v2-6-0.js';
import { createStream as createStreamV2_7_0, hashSeed as hashSeedV2_7_0 } from '../src/engines/rng-v2-7-0.js';
import { createStream as createStreamV2_8_0, hashSeed as hashSeedV2_8_0 } from '../src/engines/rng-v2-8-0.js';
import { createStream as createStreamV2_9_0, hashSeed as hashSeedV2_9_0 } from '../src/engines/rng-v2-9-0.js';
import { renderSvgV1_0_0 } from '../src/engines/svg-v1-0-0.js';
import { renderSvgV1_1_0 } from '../src/engines/svg-v1-1-0.js';
import { renderSvgV1_2_0 } from '../src/engines/svg-v1-2-0.js';
import { renderSvgV1_3_0 } from '../src/engines/svg-v1-3-0.js';
import { renderSvgV1_4_0 } from '../src/engines/svg-v1-4-0.js';
import { renderSvgV1_5_0 } from '../src/engines/svg-v1-5-0.js';
import { renderSvgV1_6_0 } from '../src/engines/svg-v1-6-0.js';
import { renderSvgV1_7_0 } from '../src/engines/svg-v1-7-0.js';
import { renderSvgV2_0_0 } from '../src/engines/svg-v2-0-0.js';
import { renderSvgV2_1_0 } from '../src/engines/svg-v2-1-0.js';
import { generate, parseRecipe, renderSvg } from '../src/index.js';
import type { Scene } from '../src/scene.js';

const packageRoot = join(import.meta.dirname, '..');
const enginesDir = join(packageRoot, 'src', 'engines');

type RngVectors = {
  engineVersion: string;
  provenance: { sourceCommit: string; runtime: Record<string, string> };
  hashSeed: Record<string, number>;
  streams: Record<string, number[]>;
};

function readVectors(engineVersion: string): RngVectors {
  return JSON.parse(
    readFileSync(join(packageRoot, 'fixtures', 'engines', engineVersion, 'rng-vectors.json'), 'utf8')
  ) as RngVectors;
}

function sample(
  hashSeed: (input: string) => number,
  createStream: typeof createStreamV1_0_0,
  frozen: RngVectors
) {
  expect(Object.fromEntries(Object.keys(frozen.hashSeed).map((input) => [input, hashSeed(input)]))).toEqual(
    frozen.hashSeed
  );
  for (const [name, values] of Object.entries(frozen.streams)) {
    const stream = createStream('golden', 0, name as 'position');
    expect(Array.from({ length: values.length }, () => stream.float())).toEqual(values);
  }
}

describe('frozen RNG, SVG, and schema defaults', () => {
  it('records provenance for historical RNG vectors', () => {
    for (const engineVersion of [
      '1.0.0',
      '1.1.0',
      '1.2.0',
      '1.3.0',
      '1.4.0',
      '1.5.0',
      '1.6.0',
      '1.7.0',
      '2.0.0',
      '2.1.0',
      '2.2.0',
      '2.3.0',
      '2.4.0',
      '2.5.0',
      '2.6.0',
      '2.7.0',
      '2.8.0',
      '2.9.0'
    ]) {
      const frozen = readVectors(engineVersion);
      expect(frozen.engineVersion).toBe(engineVersion);
      expect(frozen.provenance.sourceCommit).toMatch(/^[0-9a-f]{40}$/);
      expect(frozen.provenance.runtime.pureRand).toBe('8.4.2');
      expect(frozen.provenance.runtime.generator).toBe('xoroshiro128plus');
    }
  });

  it('keeps 1.0.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_0_0, createStreamV1_0_0, readVectors('1.0.0'));
  });

  it('keeps 1.1.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_1_0, createStreamV1_1_0, readVectors('1.1.0'));
  });

  it('keeps 1.2.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_2_0, createStreamV1_2_0, readVectors('1.2.0'));
  });

  it('keeps 1.3.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_3_0, createStreamV1_3_0, readVectors('1.3.0'));
  });

  it('keeps 1.4.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_4_0, createStreamV1_4_0, readVectors('1.4.0'));
  });

  it('keeps 1.5.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_5_0, createStreamV1_5_0, readVectors('1.5.0'));
  });

  it('keeps 1.6.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_6_0, createStreamV1_6_0, readVectors('1.6.0'));
  });

  it('keeps 1.7.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV1_7_0, createStreamV1_7_0, readVectors('1.7.0'));
  });

  it('keeps 2.0.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_0_0, createStreamV2_0_0, readVectors('2.0.0'));
  });

  it('keeps 2.1.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_1_0, createStreamV2_1_0, readVectors('2.1.0'));
  });

  it('keeps 2.2.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_2_0, createStreamV2_2_0, readVectors('2.2.0'));
  });

  it('keeps 2.3.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_3_0, createStreamV2_3_0, readVectors('2.3.0'));
  });

  it('keeps 2.4.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_4_0, createStreamV2_4_0, readVectors('2.4.0'));
  });

  it('keeps 2.5.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_5_0, createStreamV2_5_0, readVectors('2.5.0'));
  });

  it('keeps 2.6.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_6_0, createStreamV2_6_0, readVectors('2.6.0'));
  });

  it('keeps 2.7.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_7_0, createStreamV2_7_0, readVectors('2.7.0'));
  });

  it('keeps 2.8.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_8_0, createStreamV2_8_0, readVectors('2.8.0'));
  });

  it('keeps 2.9.0 hashSeed and stream floats unchanged', () => {
    sample(hashSeedV2_9_0, createStreamV2_9_0, readVectors('2.9.0'));
  });

  it('does not let live generate/random/render modules feed historical engines', () => {
    const forbidden = ['../random.js', '../render/render-svg.js', '../render/render-png.js'];
    for (const file of [
      'v1-0-0.ts',
      'v1-1-0.ts',
      'v1-2-0.ts',
      'v1-3-0.ts',
      'v1-4-0.ts',
      'v1-5-0.ts',
      'v1-6-0.ts',
      'v1-7-0.ts',
      'v2-0-0.ts',
      'v2-1-0.ts',
      'v2-2-0.ts',
      'v2-3-0.ts',
      'v2-4-0.ts',
      'v2-5-0.ts',
      'v2-6-0.ts',
      'v2-7-0.ts',
      'v2-8-0.ts',
      'v2-9-0.ts',
      'color-v1-7-0.ts',
      'color-v2-3-0.ts',
      'color-v2-4-0.ts',
      'pixel-condition-v2-1-0.ts',
      'pixel-condition-v2-2-0.ts',
      'pixel-condition-v2-3-0.ts',
      'pixel-condition-v2-4-0.ts',
      'image-v2-1-0.ts',
      'image-v2-2-0.ts',
      'image-v2-3-0.ts',
      'image-v2-4-0.ts',
      'png-v1-4-0.ts',
      'rng-v2-3-0.ts',
      'rng-v2-4-0.ts',
      'rng-v2-5-0.ts',
      'rng-v2-6-0.ts',
      'rng-v2-7-0.ts',
      'rng-v2-8-0.ts',
      'rng-v2-9-0.ts',
      'svg-v2-3-0.ts',
      'svg-v2-4-0.ts',
      'svg-v2-5-0.ts',
      'svg-v2-6-0.ts',
      'svg-v2-7-0.ts',
      'svg-v2-8-0.ts',
      'svg-v2-9-0.ts',
      'field-v2-5-0.ts',
      'field-v2-6-0.ts',
      'field-v2-7-0.ts',
      'field-v2-8-0.ts',
      'field-v2-9-0.ts'
    ]) {
      const source = readFileSync(join(enginesDir, file), 'utf8');
      for (const spec of forbidden) {
        expect(source, `${file} must not import ${spec}`).not.toContain(spec);
      }
    }
  });

  it('renders a frozen 1.0.0 scene with the 1.0.0 SVG file, not a later renderer', () => {
    const scene = JSON.parse(
      readFileSync(join(packageRoot, 'fixtures', 'engine-compat', '1.0.0', 'grid-minimal.scene.json'), 'utf8')
    ) as Scene;
    const goldenSvg = readFileSync(
      join(packageRoot, 'fixtures', 'engine-compat', '1.0.0', 'grid-minimal.svg'),
      'utf8'
    );
    expect(renderSvgV1_0_0(scene)).toBe(goldenSvg);
    expect(renderSvg(scene)).toBe(goldenSvg);
    expect(renderSvgV1_1_0({ ...scene, engineVersion: '1.1.0' })).toBe(goldenSvg);
    expect(renderSvgV1_2_0({ ...scene, engineVersion: '1.2.0' })).toBe(goldenSvg);
    expect(renderSvgV1_3_0({ ...scene, engineVersion: '1.3.0' })).toBe(goldenSvg);
    expect(renderSvgV1_4_0({ ...scene, engineVersion: '1.4.0' })).toBe(goldenSvg);
    expect(renderSvgV1_5_0({ ...scene, engineVersion: '1.5.0' })).toBe(goldenSvg);
    expect(renderSvgV1_6_0({ ...scene, engineVersion: '1.6.0' })).toBe(goldenSvg);
    expect(renderSvgV1_7_0({ ...scene, engineVersion: '1.7.0' })).toBe(goldenSvg);
    expect(renderSvgV2_0_0({ ...scene, engineVersion: '2.0.0' })).toBe(goldenSvg);
    expect(renderSvgV2_1_0({ ...scene, engineVersion: '2.1.0' })).toBe(goldenSvg);
  });

  it('preserves schemaVersion 1 omitted-field defaults', () => {
    const omitted = JSON.parse(
      readFileSync(join(packageRoot, 'fixtures', 'schemas', 'v1', 'omitted-fields.json'), 'utf8')
    ) as unknown;
    const applied = JSON.parse(
      readFileSync(join(packageRoot, 'fixtures', 'schemas', 'v1', 'applied-defaults.json'), 'utf8')
    ) as unknown;
    expect(parseRecipe(omitted)).toEqual(applied);
  });

  it('stamps generate 1.0.0 then SVG-dispatches on that pin', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(packageRoot, 'fixtures', 'recipes', 'v1', 'grid-minimal.json'), 'utf8'))
    );
    const scene = generate(recipe, 'golden', '1.0.0');
    expect(scene.engineVersion).toBe('1.0.0');
    expect(renderSvg(scene)).toBe(renderSvgV1_0_0(scene));
  });
});
