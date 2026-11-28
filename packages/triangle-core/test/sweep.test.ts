import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';
import { ENGINE_VERSION, generate, parseRecipe } from '../src/index.js';
import { coerceSweepValue, SweepError, splitSweepPath, sweep } from '../src/sweep/index.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const gridMinimal = join(packageRoot, 'fixtures', 'recipes', 'v1', 'grid-minimal.json');
const rawRecipe = JSON.parse(readFileSync(gridMinimal, 'utf8'));
const recipe = parseRecipe(rawRecipe);

async function triangle(...args: string[]) {
  try {
    const { stdout, stderr } = await run(tsx, [cli, ...args], { cwd: packageRoot });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

const lines = (stdout: string) =>
  stdout
    .trim()
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line));

const contactSheetGolden = join(
  packageRoot,
  'test',
  '__goldens__',
  'sweep',
  'grid-minimal-size-max.contact-sheet.sha256'
);
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

describe('sweep helper', () => {
  it('holds the seed and writes one labeled PNG per value', async () => {
    const result = sweep(recipe, 'golden', 'layers.0.designs.size.max', [16, 20, 24]);
    const baseline = generate(recipe, 'golden');
    const composition = (scene: typeof baseline) =>
      scene.items.map(({ x, y, rotation }) => ({ x, y, rotation }));

    expect(result.param).toBe('layers.0.designs.size.max');
    expect(result.seed).toBe('golden');
    expect(result.engineVersion).toBe(ENGINE_VERSION);
    expect(result.frames.map((frame) => frame.value)).toEqual([16, 20, 24]);
    expect(result.frames.map((frame) => frame.file)).toEqual([
      'sweep-0000-16.png',
      'sweep-0001-20.png',
      'sweep-0002-24.png'
    ]);
    expect(new Set(result.frames.map((frame) => frame.png.toString('base64'))).size).toBe(3);

    for (const frame of result.frames) {
      expect(frame.scene.seed).toBe('golden');
      expect(frame.scene.engineVersion).toBe(ENGINE_VERSION);
      expect(composition(frame.scene)).toEqual(composition(baseline));
      expect(frame.scene.items.every((item) => item.size !== baseline.items[0]?.size)).toBe(true);
    }

    expect(result.contactSheet).toMatchObject({ file: 'contact-sheet.png', columns: 3, rows: 1 });
    expect(result.contactSheet.width).toBeGreaterThan(0);
    expect(result.contactSheet.height).toBeGreaterThan(0);
    expect(sha256(result.contactSheet.png)).toBe(readFileSync(contactSheetGolden, 'utf8').trim());
  });

  it('coerces CLI tokens to the type of the recipe value', () => {
    expect(coerceSweepValue(1, '2', 'size.max')).toBe(2);
    expect(coerceSweepValue(true, 'false', 'invert')).toBe(false);
    expect(coerceSweepValue('defined', 2, 'basis')).toBe('2');
    expect(() => coerceSweepValue(1, 'banana', 'size.max')).toThrow(/not a finite number/);
    expect(() => coerceSweepValue(true, 'yes', 'invert')).toThrow(/not true or false/);
  });

  it('parses dot paths and rejects unsafe or empty segments', () => {
    expect(splitSweepPath('layers.0.designs.size.max')).toEqual(['layers', 0, 'designs', 'size', 'max']);
    expect(() => splitSweepPath('')).toThrow(SweepError);
    expect(() => splitSweepPath('layers..size')).toThrow(/empty segment/);
    expect(() => splitSweepPath('__proto__.polluted')).toThrow(/not a safe recipe path/);
  });

  it('rejects a missing path or object target before rendering', () => {
    expect(() => sweep(recipe, 'golden', 'layers.0.designs.nope', [1])).toThrow(/does not exist/);
    expect(() => sweep(recipe, 'golden', 'layers.0.designs.size', [3])).toThrow(/number, string, or boolean/);
  });

  it('rejects a bad value before rendering or writing output', () => {
    expect(() => sweep(recipe, 'golden', 'layers.0.designs.size.max', [12, 'banana'])).toThrow(
      /not a finite number/
    );
  });
});

describe('triangle sweep CLI', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-sweep-'));
  });

  it('writes one PNG per value plus a contact sheet and does not open the store', async () => {
    const sweepDir = join(out, 'sweep');
    const dbPath = join(out, 'art.sqlite');
    const result = await triangle(
      '--db',
      dbPath,
      'sweep',
      gridMinimal,
      '--seed',
      'golden',
      '--param',
      'layers.0.designs.size.max',
      '--values',
      '16,20,24',
      '--out',
      sweepDir
    );

    expect(result.code).toBe(0);
    const printed = JSON.parse(result.stdout.trim());
    expect(printed).toMatchObject({
      seed: 'golden',
      param: 'layers.0.designs.size.max',
      engineVersion: ENGINE_VERSION,
      columns: 3,
      rows: 1
    });
    expect(printed.frames.map((frame: { value: number }) => frame.value)).toEqual([16, 20, 24]);
    expect(pngSize(printed.contactSheet)).toEqual({
      width: printed.width,
      height: printed.height
    });
    for (const frame of printed.frames) {
      expect(pngSize(frame.path)).toEqual({ width: 400, height: 500 });
      expect(frame.items).toBe(30);
    }
    expect(existsSync(dbPath)).toBe(false);
  });

  it('reproduces frames and the contact sheet byte-for-byte for the same seed', async () => {
    const firstDir = join(out, 'first');
    const secondDir = join(out, 'second');
    const args = (dir: string) => [
      'sweep',
      gridMinimal,
      '--seed',
      'again',
      '--param',
      'layers.0.designs.size.max',
      '--values',
      '16,20,24',
      '--out',
      dir
    ];
    const first = JSON.parse((await triangle(...args(firstDir))).stdout.trim());
    const second = JSON.parse((await triangle(...args(secondDir))).stdout.trim());

    expect(readFileSync(first.contactSheet)).toEqual(readFileSync(second.contactSheet));
    for (const [index, frame] of first.frames.entries()) {
      expect(readFileSync(frame.path)).toEqual(readFileSync(second.frames[index].path));
    }
  });

  it('fails on an invalid path and writes no output', async () => {
    const sweepDir = join(out, 'bad-path');
    const result = await triangle(
      'sweep',
      gridMinimal,
      '--seed',
      'golden',
      '--param',
      'layers.0.designs.nope',
      '--values',
      '16,20',
      '--out',
      sweepDir
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('sweep: --param "layers.0.designs.nope" does not exist');
    expect(existsSync(sweepDir)).toBe(false);
  });

  it('fails on an invalid value and writes no output', async () => {
    const sweepDir = join(out, 'bad-value');
    const result = await triangle(
      'sweep',
      gridMinimal,
      '--seed',
      'golden',
      '--param',
      'layers.0.designs.size.max',
      '--values',
      '12,banana',
      '--out',
      sweepDir
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('is not a finite number');
    expect(existsSync(sweepDir)).toBe(false);
  });

  it('sweeping a stored recipe adds no rolls', async () => {
    const dbPath = join(out, 'art.sqlite');
    await triangle('--db', dbPath, 'save', gridMinimal, '--name', 'grid-minimal');
    await triangle('--db', dbPath, 'roll', 'grid-minimal', '--save', '-n', '1', '-f', 'none');
    const before = lines((await triangle('--db', dbPath, 'rolls', 'grid-minimal')).stdout);
    expect(before).toHaveLength(1);

    const result = await triangle(
      '--db',
      dbPath,
      'sweep',
      'grid-minimal',
      '--seed',
      'golden',
      '--param',
      'layers.0.designs.size.max',
      '--values',
      '16,20',
      '--out',
      join(out, 'stored')
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout.trim()).frames).toHaveLength(2);

    const after = lines((await triangle('--db', dbPath, 'rolls', 'grid-minimal')).stdout);
    expect(after).toEqual(before);
  });
});
