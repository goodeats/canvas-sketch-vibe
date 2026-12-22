import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';
import { generate, parseRecipe, renderSvg } from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';
import {
  LOOP_FRAME_CAP,
  loopValues,
  loopWarnings,
  type RunLoopInput,
  runLoop
} from '../src/sequence/run-loop.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const recipesDir = join(packageRoot, 'fixtures', 'recipes', 'v1');
const loopsDir = join(packageRoot, 'fixtures', 'loops');

const tinyRecipeRaw = {
  schemaVersion: 1,
  name: 'loop-tiny',
  canvas: { width: 64, height: 36, background: '#101018' },
  layers: [
    {
      designs: {
        layout: { style: 'grid', rows: 4, columns: 6 },
        size: { min: 6, max: 10, format: 'percent', basis: 'canvas-width' },
        palette: ['#f4a261'],
        fill: { basis: 'defined', color: '#f4a261' },
        stroke: { basis: 'none' },
        rotate: { basis: 'defined', value: 0 },
        fields: [
          {
            type: 'wave',
            target: 'colour',
            range: { min: -0.3, max: 0.3 },
            angle: 90,
            frequency: 2,
            phase: 0
          }
        ]
      }
    }
  ]
};
const tinyRecipe = parseRecipe(tinyRecipeRaw);
const phaseParam = 'layers.0.designs.fields.0.phase';

/** Every loop fixture with its documented engine pin and parameter path. */
const LOOP_FIXTURES: Record<string, { engine: string; param: string }> = {
  'breathing-grid.json': { engine: '2.14.0', param: phaseParam },
  'breathing-tessellation.json': { engine: '2.5.0', param: phaseParam },
  'slow-mood-shift.json': { engine: '2.5.0', param: phaseParam }
};

function loopInput(overrides: Partial<RunLoopInput> & { outDir: string }): RunLoopInput {
  return {
    recipe: tinyRecipe,
    seed: 'loop-test',
    engineVersion: '2.5.0',
    param: phaseParam,
    from: 0,
    to: 1,
    frames: 4,
    fps: 12,
    loop: true,
    ...overrides
  };
}

function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function triangle(...args: string[]) {
  try {
    const { stdout, stderr } = await run(tsx, [cli, ...args], { cwd: packageRoot });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

describe('loopValues', () => {
  it('walks end-exclusively by default so the one-past-the-end step wraps to frame 0', () => {
    const values = loopValues(0, 1, 4, true);
    expect(values).toEqual([0, 0.25, 0.5, 0.75]);
    expect(values.at(-1)).toBe(0.75);
    // The step after the last frame is `to` (1 turn). A phase of 1 is the same
    // turn as frame 0's 0, so the loop closes without repeating frame 0.
    const onePastTheEnd = 0 + (1 - 0) * (4 / 4);
    expect(onePastTheEnd % 1).toBeCloseTo(values[0]! % 1);
  });

  it('includes the end with --no-loop', () => {
    expect(loopValues(0, 1, 4, false)).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it('uses from for a single frame in both modes', () => {
    expect(loopValues(0.4, 0.9, 1, true)).toEqual([0.4]);
    expect(loopValues(0.4, 0.9, 1, false)).toEqual([0.4]);
  });

  it('accepts non-integer endpoints and a descending span', () => {
    expect(loopValues(0.25, -0.75, 4, true)).toEqual([0.25, 0, -0.25, -0.5]);
  });

  it('rejects invalid frame counts and non-finite endpoints', () => {
    for (const frames of [0, -1, 1.5, Number.NaN]) {
      expect(() => loopValues(0, 1, frames, true)).toThrow(/frames must be an integer/);
    }
    expect(() => loopValues(Number.NaN, 1, 2, true)).toThrow(/finite numbers/);
    expect(() => loopValues(0, Number.POSITIVE_INFINITY, 2, true)).toThrow(/finite numbers/);
  });
});

describe('loopWarnings', () => {
  it('warns above 240 frames and above 3840x2160 pixels, never at the limit', () => {
    expect(loopWarnings({ frames: 240, width: 64, height: 36 })).toEqual([]);
    const many = loopWarnings({ frames: 241, width: 64, height: 36 });
    expect(many).toHaveLength(1);
    expect(many[0]).toContain('240');

    expect(loopWarnings({ frames: 4, width: 3840, height: 2160 })).toEqual([]);
    const big = loopWarnings({ frames: 4, width: 3841, height: 2160 });
    expect(big).toHaveLength(1);
    expect(big[0]).toContain('8.3 MP');
  });
});

describe('runLoop', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-loop-'));
  });

  it('rejects placement retry before creating output', () => {
    const retryRecipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesDir, 'placement-retry-subject.json'), 'utf8'))
    );
    const outDir = join(out, 'retry');
    expect(() =>
      runLoop(loopInput({ recipe: retryRecipe, param: 'layers.0.designs.size.max', outDir }))
    ).toThrow(/placement action "retry"/);
    expect(existsSync(outDir)).toBe(false);
  });

  it('rejects a missing or non-number path before creating output', () => {
    const missingDir = join(out, 'missing');
    expect(() => runLoop(loopInput({ param: 'layers.0.designs.nope', outDir: missingDir }))).toThrow(
      /does not exist/
    );
    expect(existsSync(missingDir)).toBe(false);

    const objectDir = join(out, 'object');
    expect(() => runLoop(loopInput({ param: 'layers.0.designs', outDir: objectDir }))).toThrow(
      /must point at a number/
    );
    expect(existsSync(objectDir)).toBe(false);
  });

  it('fails fast when a walked value is outside the schema range', () => {
    const outDir = join(out, 'phase-range');
    expect(() => runLoop(loopInput({ from: 0, to: 2, frames: 4, outDir }))).toThrow(
      /is invalid for "layers\.0\.designs\.fields\.0\.phase"/
    );
    expect(existsSync(outDir)).toBe(false);
  });

  it('rejects an unreleased engine and a frame count over the loop cap', () => {
    expect(() => runLoop(loopInput({ engineVersion: '9.9.9', outDir: join(out, 'engine') }))).toThrow(
      /not retained/
    );
    expect(() => runLoop(loopInput({ frames: LOOP_FRAME_CAP + 1, outDir: join(out, 'frames') }))).toThrow(
      new RegExp(`integer from 1 to ${LOOP_FRAME_CAP}`)
    );
  });

  it('renders frame 0 exactly like a direct render at the from value', () => {
    const result = runLoop(loopInput({ frames: 2, outDir: join(out, 'frame-zero') }));
    const direct = renderPng(renderSvg(generate(tinyRecipe, 'loop-test', '2.5.0')));
    expect(readFileSync(result.framePaths[0]!)).toEqual(direct);
  });

  it('is byte-identical across runs and writes the documented manifest', () => {
    const first = runLoop(loopInput({ frames: 3, outDir: join(out, 'first') }));
    const second = runLoop(loopInput({ frames: 3, outDir: join(out, 'second') }));

    expect(readFileSync(first.manifestPath)).toEqual(readFileSync(second.manifestPath));
    for (const [index, framePath] of first.framePaths.entries()) {
      expect(readFileSync(framePath)).toEqual(readFileSync(second.framePaths[index]!));
    }

    expect(first.manifest).toMatchObject({
      seed: 'loop-test',
      engineVersion: '2.5.0',
      fps: 12,
      layer: 0,
      input: 'loop',
      frameCount: 3,
      sourceFrameCount: 3,
      truncated: false,
      loop: { param: phaseParam, from: 0, to: 1, closed: true, frames: 3 }
    });
    expect(first.manifest.frames[0]).toMatchObject({
      index: 0,
      seed: 'loop-test',
      engineVersion: '2.5.0',
      fps: 12,
      file: 'frame-0000.png',
      value: 0
    });
    expect('sourceFrameHash' in first.manifest.frames[0]!).toBe(false);
  });

  it('round-trips through the existing GIF encoder', async () => {
    const sequenceDir = join(out, 'loop');
    runLoop(loopInput({ frames: 4, seed: 'gif', outDir: sequenceDir }));
    const encodeDir = join(out, 'gif');

    const result = await triangle('encode', sequenceDir, '--gif', '-o', encodeDir);
    expect(result.code, result.stderr).toBe(0);
    const encoded = JSON.parse(result.stdout) as { format: string[]; gif: string };
    expect(encoded.format).toEqual(['gif']);
    const gif = readFileSync(encoded.gif);
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  });
});

describe('triangle loop CLI', () => {
  let out: string;
  let tinyPath: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-loop-cli-'));
    tinyPath = join(out, 'tiny.json');
    writeFileSync(tinyPath, JSON.stringify(tinyRecipeRaw));
  });

  it('writes frames plus sequence.json and prints the summary', async () => {
    const outDir = join(out, 'cli');
    const result = await triangle(
      'loop',
      tinyPath,
      '--engine',
      '2.5.0',
      '--param',
      phaseParam,
      '--frames',
      '4',
      '--fps',
      '12',
      '--seed',
      'cli',
      '--width',
      '48',
      '-o',
      outDir
    );

    expect(result.code, result.stderr).toBe(0);
    const printed = JSON.parse(result.stdout) as {
      seed: string;
      engineVersion: string;
      param: string;
      from: number;
      to: number;
      frames: number;
      fps: number;
      loop: boolean;
      width: number | null;
      warnings: string[];
      manifest: string;
      outDir: string;
    };
    expect(printed).toMatchObject({
      seed: 'cli',
      engineVersion: '2.5.0',
      param: phaseParam,
      from: 0,
      to: 1,
      frames: 4,
      fps: 12,
      loop: true,
      width: 48,
      warnings: [],
      manifest: join(outDir, 'sequence.json'),
      outDir
    });

    const manifest = JSON.parse(readFileSync(printed.manifest, 'utf8')) as {
      frames: Array<{ file: string; value: number }>;
      loop: { closed: boolean; frames: number };
    };
    expect(manifest.frames).toHaveLength(4);
    expect(manifest.loop).toEqual({ param: phaseParam, from: 0, to: 1, closed: true, frames: 4 });
    for (const frame of manifest.frames) {
      expect(pngSize(join(outDir, frame.file)).width).toBe(48);
    }
  });

  it('includes the end value with --no-loop', async () => {
    const outDir = join(out, 'no-loop');
    const result = await triangle(
      'loop',
      tinyPath,
      '--engine',
      '2.5.0',
      '--param',
      phaseParam,
      '--from',
      '0',
      '--to',
      '1',
      '--frames',
      '4',
      '--seed',
      'ramp',
      '--no-loop',
      '-o',
      outDir
    );

    expect(result.code, result.stderr).toBe(0);
    const printed = JSON.parse(result.stdout) as { loop: boolean; manifest: string };
    expect(printed.loop).toBe(false);
    const manifest = JSON.parse(readFileSync(printed.manifest, 'utf8')) as {
      frames: Array<{ value: number }>;
      loop: { closed: boolean };
    };
    expect(manifest.loop.closed).toBe(false);
    expect(manifest.frames.map((frame) => frame.value)).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it('fails on an invalid path and writes no output', async () => {
    const outDir = join(out, 'bad');
    const result = await triangle(
      'loop',
      tinyPath,
      '--engine',
      '2.5.0',
      '--param',
      'layers.0.designs.nope',
      '--frames',
      '4',
      '-o',
      outDir
    );
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('loop: --param "layers.0.designs.nope" does not exist');
    expect(existsSync(outDir)).toBe(false);
  });
});

describe('loop fixture recipes', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-loop-fixtures-'));
  });

  it('lists every fixture in the documented table', () => {
    const files = readdirSync(loopsDir)
      .filter((file) => file.endsWith('.json'))
      .sort();
    expect(files).toEqual(Object.keys(LOOP_FIXTURES).sort());
  });

  for (const [file, documented] of Object.entries(LOOP_FIXTURES)) {
    it(`${file} parses and renders two frames at its documented pin and param`, () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(loopsDir, file), 'utf8')));
      const result = runLoop({
        recipe,
        seed: 'fixture-loop',
        engineVersion: documented.engine,
        param: documented.param,
        from: 0,
        to: 1,
        frames: 2,
        fps: 24,
        loop: true,
        outDir: join(out, file.replace('.json', '')),
        width: 96
      });

      expect(result.framePaths).toHaveLength(2);
      expect(result.manifest.loop.param).toBe(documented.param);
      for (const framePath of result.framePaths) {
        expect(pngSize(framePath).width).toBe(96);
      }
    });
  }
});
