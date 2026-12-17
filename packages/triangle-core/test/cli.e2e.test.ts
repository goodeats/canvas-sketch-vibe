import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';
import { ENGINE_RELEASE_CATALOG } from '../src/engine-info.js';
import { ENGINE_VERSION, generate, parseRecipe, renderSvg, type Scene } from '../src/index.js';
import { artwork } from './artwork.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const greenField = join(packageRoot, 'fixtures', 'recipes', 'v1', 'green-field.json');
const layeredStroke = join(packageRoot, 'fixtures', 'recipes', 'v1', 'layered-stroke.json');
const offsetGrids = join(packageRoot, 'fixtures', 'recipes', 'v1', 'offset-grids.json');
const posterGrid = join(packageRoot, 'fixtures', 'recipes', 'v1', 'poster-mosaic-grid.json');
const tessellateGrout = join(packageRoot, 'fixtures', 'recipes', 'v1', 'tessellate-grout.json');
const plotTessellate = join(packageRoot, 'fixtures', 'recipes', 'v1', 'plot-tessellate.json');
const strokeWidthRange = join(packageRoot, 'fixtures', 'recipes', 'v1', 'stroke-width-range.json');
const colorRange = join(packageRoot, 'fixtures', 'recipes', 'v1', 'color-range.json');
const placementSkip = join(packageRoot, 'fixtures', 'recipes', 'v1', 'placement-skip-quadrant.json');
const paintStack = join(packageRoot, 'fixtures', 'recipes', 'v1', 'paint-stack.json');
const designStack = join(packageRoot, 'fixtures', 'recipes', 'v1', 'design-stack.json');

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
    .map((line) => JSON.parse(line));

describe('triangle CLI', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-e2e-'));
  });

  it('lists the typed release catalog without opening a store', async () => {
    const db = join(out, 'missing', 'data.sqlite');
    const result = await triangle('--db', db, 'engines', '--json');
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(ENGINE_RELEASE_CATALOG);
    expect(existsSync(db)).toBe(false);
  });

  it('rolls a paint stack with per-paint opacity and skips the hidden paint', async () => {
    const result = await triangle('roll', paintStack, '--seed', 'e2e', '--out', out, '--format', 'both');
    expect(result.code, result.stderr).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'e2e', items: 25, engineVersion: ENGINE_VERSION });
    const svg = readFileSync(roll.svg, 'utf8');
    expect(svg).toContain('fill-opacity="0.45"');
    expect(svg).toContain('stroke-opacity="0.8"');
    expect(svg).not.toContain('#abcdef');
    expect(pngSize(roll.png)).toEqual({ width: 640, height: 640 });
  });

  it('rolls a design stack using the topmost visible layout, size, palette, and rotate', async () => {
    const result = await triangle('roll', designStack, '--seed', 'e2e', '--out', out, '--format', 'both');
    expect(result.code, result.stderr).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'e2e', items: 25, engineVersion: ENGINE_VERSION });
    const svg = readFileSync(roll.svg, 'utf8');
    expect(svg).toContain('#f4a261');
    expect(svg).toContain('#e76f51');
    expect(svg).toContain('#e9c46a');
    expect(svg).not.toContain('#94a3b8');
    expect(pngSize(roll.png)).toEqual({ width: 640, height: 640 });
  });

  it('rolls a recipe into SVG + PNG files at the canvas size', async () => {
    const result = await triangle('roll', greenField, '--seed', 'e2e', '--out', out, '--scene');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'e2e', items: 2500, engineVersion: ENGINE_VERSION });
    expect(readFileSync(roll.svg, 'utf8')).toContain('<svg');
    expect(pngSize(roll.png)).toEqual({ width: 1080, height: 1080 });
    expect(JSON.parse(readFileSync(roll.scene, 'utf8')).items).toHaveLength(2500);
  });

  it('reproduces a roll byte-for-byte from its seed', async () => {
    const first = lines(
      (await triangle('roll', greenField, '-s', 'again', '-o', join(out, 'a'), '-f', 'svg')).stdout
    )[0];
    const second = lines(
      (await triangle('roll', greenField, '-s', 'again', '-o', join(out, 'b'), '-f', 'svg')).stdout
    )[0];
    expect(readFileSync(second.svg, 'utf8')).toBe(readFileSync(first.svg, 'utf8'));
  });

  it('gives every roll in a batch a fresh seed', async () => {
    const result = await triangle('roll', greenField, '--count', '3', '--out', out, '--format', 'svg');
    expect(result.code).toBe(0);
    const seeds = lines(result.stdout).map((roll) => roll.seed);
    expect(new Set(seeds).size).toBe(3);
  });

  it('scales the PNG with --width', async () => {
    const [roll] = lines(
      (await triangle('roll', greenField, '-s', 'small', '-o', out, '-f', 'png', '-w', '300')).stdout
    );
    expect(pngSize(roll.png)).toEqual({ width: 300, height: 300 });
  });

  it('writes a deterministic plot SVG from a recipe and seed', async () => {
    const first = lines(
      (await triangle('roll', plotTessellate, '-s', 'plot', '-o', join(out, 'a'), '-f', 'none', '--plot'))
        .stdout
    )[0];
    const second = lines(
      (await triangle('roll', plotTessellate, '-s', 'plot', '-o', join(out, 'b'), '-f', 'none', '--plot'))
        .stdout
    )[0];
    expect(first.plot).toMatch(/\.plot\.svg$/);
    const plot = readFileSync(first.plot, 'utf8');
    expect(plot).toContain('inkscape:groupmode="layer"');
    expect(plot).not.toContain('<rect');
    expect(readFileSync(second.plot, 'utf8')).toBe(plot);
  });

  it('validates a good recipe', async () => {
    const result = await triangle('validate', greenField);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      ok: true,
      schemaVersion: 1,
      name: 'green-field',
      warnings: []
    });
  });

  it('rejects a bad recipe with the path of each problem', async () => {
    const bad = join(out, 'bad.json');
    const recipe = JSON.parse(readFileSync(greenField, 'utf8'));
    recipe.layers[0].designs.fill = { basis: 'defined' };
    recipe.layers[0].designs.sizee = {};
    writeFileSync(bad, JSON.stringify(recipe));

    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('invalid recipe');
    expect(result.stderr).toContain('layers[0].designs.fill.color');
    expect(result.stderr).toContain('sizee');
  });

  it('rolls a framed offset-grids recipe to the same SVG and scene as the engine', async () => {
    const result = await triangle('roll', offsetGrids, '-s', 'golden', '-o', out, '-f', 'svg', '--scene');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 624, engineVersion: ENGINE_VERSION });
    const golden = readFileSync(join(packageRoot, 'test', '__goldens__', 'v1', 'offset-grids.svg'), 'utf8');
    expect(readFileSync(roll.svg, 'utf8')).toBe(golden);
    const recipe = parseRecipe(JSON.parse(readFileSync(offsetGrids, 'utf8')));
    expect(JSON.parse(readFileSync(roll.scene, 'utf8'))).toEqual(generate(recipe, 'golden'));
  });

  it('rolls a multi-layer recipe to the same SVG as the engine golden', async () => {
    const result = await triangle('roll', layeredStroke, '-s', 'golden', '-o', out, '-f', 'svg');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 800, engineVersion: ENGINE_VERSION });
    const golden = readFileSync(join(packageRoot, 'test', '__goldens__', 'v1', 'layered-stroke.svg'), 'utf8');
    expect(readFileSync(roll.svg, 'utf8')).toBe(golden);
  });

  it('rolls a pixel mosaic to the same SVG as the engine golden', async () => {
    const result = await triangle('roll', posterGrid, '-s', 'golden', '-o', out, '-f', 'svg');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 576, engineVersion: ENGINE_VERSION });
    const golden = readFileSync(
      join(packageRoot, 'test', '__goldens__', 'v1', 'poster-mosaic-grid.svg'),
      'utf8'
    );
    expect(readFileSync(roll.svg, 'utf8')).toBe(golden);
  });

  it('rolls a tessellate grout recipe to the same SVG and scene as the engine goldens', async () => {
    const result = await triangle('roll', tessellateGrout, '-s', 'golden', '-o', out, '-f', 'svg', '--scene');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 170, engineVersion: ENGINE_VERSION });
    const goldens = join(packageRoot, 'test', '__goldens__', 'v1');
    expect(readFileSync(roll.svg, 'utf8')).toBe(readFileSync(join(goldens, 'tessellate-grout.svg'), 'utf8'));
    const rolled = JSON.parse(readFileSync(roll.scene, 'utf8')) as Scene;
    const golden = JSON.parse(readFileSync(join(goldens, 'tessellate-grout.scene.json'), 'utf8')) as Scene;
    expect(golden.engineVersion).toBe('1.5.0');
    expect(artwork(rolled)).toEqual(artwork(golden));
  });

  it('rolls a stroke-width range to the same SVG and scene as the engine goldens', async () => {
    const result = await triangle(
      'roll',
      strokeWidthRange,
      '-s',
      'golden',
      '-o',
      out,
      '-f',
      'svg',
      '--scene'
    );
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 24, engineVersion: ENGINE_VERSION });
    const goldens = join(packageRoot, 'test', '__goldens__', 'v1');
    expect(readFileSync(roll.svg, 'utf8')).toBe(
      readFileSync(join(goldens, 'stroke-width-range.svg'), 'utf8')
    );
    const rolled = JSON.parse(readFileSync(roll.scene, 'utf8')) as Scene;
    const golden = JSON.parse(readFileSync(join(goldens, 'stroke-width-range.scene.json'), 'utf8')) as Scene;
    expect(golden.engineVersion).toBe('1.6.0');
    expect(artwork(rolled)).toEqual(artwork(golden));
  });

  it('rolls a color range to the same SVG and scene as the engine goldens', async () => {
    const result = await triangle('roll', colorRange, '-s', 'golden', '-o', out, '-f', 'svg', '--scene');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 54, engineVersion: ENGINE_VERSION });
    const goldens = join(packageRoot, 'test', '__goldens__', 'v1');
    expect(readFileSync(roll.svg, 'utf8')).toBe(readFileSync(join(goldens, 'color-range.svg'), 'utf8'));
    const rolled = JSON.parse(readFileSync(roll.scene, 'utf8')) as Scene;
    const golden = JSON.parse(readFileSync(join(goldens, 'color-range.scene.json'), 'utf8')) as Scene;
    expect(golden.engineVersion).toBe('1.7.0');
    expect(artwork(rolled)).toEqual(artwork(golden));
  });

  it('rolls match-stroke fills to the same SVG as the engine goldens', async () => {
    const goldens = join(packageRoot, 'test', '__goldens__', 'v1');
    for (const name of ['match-stroke-range', 'match-stroke-defined', 'match-stroke-palette-random']) {
      const result = await triangle(
        'roll',
        join(packageRoot, 'fixtures', 'recipes', 'v1', `${name}.json`),
        '-s',
        'golden',
        '-o',
        out,
        '-f',
        'svg',
        '--scene'
      );
      expect(result.code).toBe(0);
      const [roll] = lines(result.stdout);
      expect(roll).toMatchObject({ seed: 'golden', items: 12, engineVersion: ENGINE_VERSION });
      expect(readFileSync(roll.svg, 'utf8')).toBe(readFileSync(join(goldens, `${name}.svg`), 'utf8'));
      const rolled = JSON.parse(readFileSync(roll.scene, 'utf8')) as Scene;
      const golden = JSON.parse(readFileSync(join(goldens, `${name}.scene.json`), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('2.0.0');
      expect(artwork(rolled)).toEqual(artwork(golden));
    }
  });

  it('rolls a placement skip recipe to the same scene as the engine', async () => {
    const result = await triangle('roll', placementSkip, '-s', 'golden', '-o', out, '-f', 'svg', '--scene');
    expect(result.code).toBe(0);
    const [roll] = lines(result.stdout);
    expect(roll).toMatchObject({ seed: 'golden', items: 48, engineVersion: ENGINE_VERSION });
    const recipe = parseRecipe(JSON.parse(readFileSync(placementSkip, 'utf8')));
    const scene = generate(recipe, 'golden');
    expect(JSON.parse(readFileSync(roll.scene, 'utf8'))).toEqual(scene);
    expect(readFileSync(roll.svg, 'utf8')).toBe(renderSvg(scene));
  });

  it('rejects a color range whose endpoint is not #rrggbb', async () => {
    const bad = join(out, 'bad-color-range.json');
    const recipe = JSON.parse(readFileSync(colorRange, 'utf8'));
    recipe.layers[0].designs.fill.from = 'magenta';
    writeFileSync(bad, JSON.stringify(recipe));
    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('layers[0].designs.fill.from');
    expect(result.stderr).toContain('expected a #rrggbb color');
  });

  it('rejects a line width range whose max is below min', async () => {
    const bad = join(out, 'bad-line-range.json');
    const recipe = JSON.parse(readFileSync(strokeWidthRange, 'utf8'));
    recipe.layers[0].designs.line.width = { min: 2, max: 0.5 };
    writeFileSync(bad, JSON.stringify(recipe));
    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('layers[0].designs.line.width.max');
    expect(result.stderr).toContain('max must be >= min');
  });

  it('rejects a rotated tessellate recipe on validate with the rotate path', async () => {
    const bad = join(out, 'rotated-tessellate.json');
    const recipe = JSON.parse(readFileSync(tessellateGrout, 'utf8'));
    recipe.layers[0].designs.rotate = { basis: 'defined', value: 90 };
    writeFileSync(bad, JSON.stringify(recipe));
    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('layers[0].designs.rotate');
    expect(result.stderr).toContain('tessellate');
  });

  it('rejects a current-engine item-budget overflow on validate', async () => {
    const bad = join(out, 'over-budget.json');
    const recipe = JSON.parse(readFileSync(greenField, 'utf8')) as {
      layers: { designs: Record<string, unknown> }[];
    };
    const base = recipe.layers[0]?.designs;
    if (!base) throw new Error('green-field has no layer');
    recipe.layers = [
      { designs: { ...base, layout: { style: 'random', count: 150_000 } } },
      { designs: { ...base, layout: { style: 'random', count: 50_001 } } }
    ];
    writeFileSync(bad, JSON.stringify(recipe));
    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('invalid recipe');
    expect(result.stderr).toMatch(/layer 1/);
    expect(result.stderr).toMatch(/200000/);
  });

  it('rejects more than 8 layers and names the layers path', async () => {
    const bad = join(out, 'nine-layers.json');
    const recipe = JSON.parse(readFileSync(greenField, 'utf8')) as {
      layers: unknown[];
    };
    recipe.layers = Array.from({ length: 9 }, () => recipe.layers[0]);
    writeFileSync(bad, JSON.stringify(recipe));
    const result = await triangle('validate', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('layers');
  });

  it('refuses recipes from a newer engine', async () => {
    const future = join(out, 'future.json');
    writeFileSync(
      future,
      JSON.stringify({ ...JSON.parse(readFileSync(greenField, 'utf8')), schemaVersion: 99 })
    );
    const result = await triangle('validate', future);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('upgrade the engine');
  });
});
