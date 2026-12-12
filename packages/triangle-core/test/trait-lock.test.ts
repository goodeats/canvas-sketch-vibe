import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_VERSION,
  generate,
  type LockTrait,
  parseRecipe,
  RecipeError,
  renderSvg,
  resolveRecipeBase,
  type Scene,
  type SceneItem,
  sceneItemId
} from '../src/index.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const goldenSeed = 'golden';
const historicalPins = [
  '1.0.0',
  '1.1.0',
  '1.2.0',
  '1.3.0',
  '1.4.0',
  '1.5.0',
  '1.6.0',
  '1.7.0',
  '2.0.0',
  '2.1.0'
] as const;

function solidUri(r: number, g: number, b: number): string {
  const png = new PNG({ width: 4, height: 4 });
  for (let i = 0; i < 16; i += 1) {
    const o = i * 4;
    png.data[o] = r;
    png.data[o + 1] = g;
    png.data[o + 2] = b;
    png.data[o + 3] = 255;
  }
  const bytes = PNG.sync.write(png, { deflateLevel: 9 });
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

const redUri = solidUri(200, 40, 40);
const blueUri = solidUri(40, 80, 200);

function scatterRecipe(input: {
  count?: number;
  uri?: string;
  fill?: Record<string, unknown>;
  size?: Record<string, unknown>;
  rotate?: Record<string, unknown>;
  stroke?: Record<string, unknown>;
  line?: Record<string, unknown>;
}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    canvas: { width: 100, height: 100, background: '#101014' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: input.count ?? 4 },
          size: input.size ?? { min: 10, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#c2410c', '#0369a1', '#15803d', '#a21caf'],
          fill: input.fill ?? { basis: 'palette-random' },
          stroke: input.stroke ?? { basis: 'none' },
          line: input.line ?? { width: 1, format: 'pixel', basis: 'size' },
          rotate: input.rotate ?? { basis: 'random', min: 0, max: 360 },
          ...(input.uri === undefined
            ? {}
            : { image: { source: { type: 'data-uri', uri: input.uri }, fit: 'fill' } })
        }
      }
    ]
  };
}

function withBase(
  recipe: Record<string, unknown>,
  scene: Scene,
  lock: LockTrait[],
  ids?: string[]
): ReturnType<typeof parseRecipe> {
  return parseRecipe({
    ...recipe,
    base: {
      scene,
      lock,
      ...(ids === undefined ? {} : { ids })
    }
  });
}

describe('trait locking from base scene (engine 2.2.0)', () => {
  it('pins ENGINE_VERSION at 2.2.0', () => {
    expect(ENGINE_VERSION).toBe('2.11.0');
  });

  it('stamps deterministic ids from seed + layer + index', () => {
    const recipe = parseRecipe(scatterRecipe({ count: 3 }));
    const scene = generate(recipe, goldenSeed);
    expect(scene.engineVersion).toBe('2.11.0');
    expect(scene.items.map((item) => item.id)).toEqual([
      sceneItemId(goldenSeed, 0, 0),
      sceneItemId(goldenSeed, 0, 1),
      sceneItemId(goldenSeed, 0, 2)
    ]);
  });

  it('matches 2.1.0 geometry and colours when base is absent (ids aside)', () => {
    const recipe = parseRecipe(scatterRecipe({ count: 5 }));
    const current = generate(recipe, goldenSeed);
    const pinned = generate(recipe, goldenSeed, '2.1.0');
    expect(current.items.map(({ id: _id, ...item }) => item)).toEqual(pinned.items);
    expect(renderSvg({ ...current, engineVersion: '2.1.0' })).toBe(renderSvg(pinned));
  });

  it('locks position while re-rolling fill', () => {
    const recipeJson = scatterRecipe({ count: 4, fill: { basis: 'random' } });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    const locked = generate(withBase(recipeJson, base, ['position']), 'reroll');
    expect(locked.items).toHaveLength(4);
    for (let i = 0; i < 4; i += 1) {
      expect(locked.items[i]!.x).toBe(base.items[i]!.x);
      expect(locked.items[i]!.y).toBe(base.items[i]!.y);
    }
    expect(locked.items.map((item) => item.fill)).not.toEqual(base.items.map((item) => item.fill));
  });

  it('locks each trait independently', () => {
    const recipeJson = scatterRecipe({
      count: 3,
      stroke: { basis: 'random' },
      line: { width: { min: 1, max: 4 }, format: 'pixel', basis: 'size' }
    });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    const cases: Array<{ lock: LockTrait; same: (a: SceneItem, b: SceneItem) => boolean }> = [
      { lock: 'position', same: (a, b) => a.x === b.x && a.y === b.y },
      { lock: 'size', same: (a, b) => a.size === b.size },
      { lock: 'rotation', same: (a, b) => a.rotation === b.rotation },
      { lock: 'fill', same: (a, b) => a.fill === b.fill },
      { lock: 'stroke', same: (a, b) => a.stroke === b.stroke },
      { lock: 'line', same: (a, b) => a.lineWidth === b.lineWidth }
    ];
    for (const { lock, same } of cases) {
      const locked = generate(withBase(recipeJson, base, [lock]), 'other-seed');
      for (let i = 0; i < 3; i += 1) {
        expect(same(locked.items[i]!, base.items[i]!), lock).toBe(true);
      }
    }
  });

  it('locks only the ids subset; other slots generate fresh', () => {
    const recipeJson = scatterRecipe({ count: 4 });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    const keep = [base.items[0]!.id!, base.items[2]!.id!];
    const locked = generate(withBase(recipeJson, base, ['position'], keep), 'subset');
    expect({ x: locked.items[0]!.x, y: locked.items[0]!.y }).toEqual({
      x: base.items[0]!.x,
      y: base.items[0]!.y
    });
    expect({ x: locked.items[2]!.x, y: locked.items[2]!.y }).toEqual({
      x: base.items[2]!.x,
      y: base.items[2]!.y
    });
    expect({ x: locked.items[1]!.x, y: locked.items[1]!.y }).not.toEqual({
      x: base.items[1]!.x,
      y: base.items[1]!.y
    });
    expect({ x: locked.items[3]!.x, y: locked.items[3]!.y }).not.toEqual({
      x: base.items[3]!.x,
      y: base.items[3]!.y
    });
  });

  it('drops base items beyond the new count', () => {
    const base = generate(parseRecipe(scatterRecipe({ count: 5 })), goldenSeed);
    const locked = generate(withBase(scatterRecipe({ count: 2 }), base, ['position', 'fill']), goldenSeed);
    expect(locked.items).toHaveLength(2);
    expect(locked.items[0]!.x).toBe(base.items[0]!.x);
    expect(locked.items[1]!.fill).toBe(base.items[1]!.fill);
  });

  it('generates fresh items beyond the base count', () => {
    const base = generate(parseRecipe(scatterRecipe({ count: 2 })), goldenSeed);
    const locked = generate(withBase(scatterRecipe({ count: 4 }), base, ['position']), 'extend');
    expect(locked.items).toHaveLength(4);
    expect(locked.items[0]!.x).toBe(base.items[0]!.x);
    expect(locked.items[1]!.y).toBe(base.items[1]!.y);
    expect(locked.items[2]!.id).toBe(sceneItemId('extend', 0, 2));
    expect(locked.items[3]!.id).toBe(sceneItemId('extend', 0, 3));
  });

  it('does not consume fill-stream draws for locked fill (skip rule)', () => {
    const recipeJson = scatterRecipe({ count: 3, fill: { basis: 'random' } });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    // Lock fill on item 0 only; items 1–2 should match a full generate's fill stream
    // as if item 0 never drew — i.e. they get the first and second draws.
    const keep = [base.items[0]!.id!];
    const locked = generate(withBase(recipeJson, base, ['fill'], keep), goldenSeed);
    const fresh = generate(parseRecipe(recipeJson), goldenSeed);
    expect(locked.items[0]!.fill).toBe(base.items[0]!.fill);
    expect(locked.items[1]!.fill).toBe(fresh.items[0]!.fill);
    expect(locked.items[2]!.fill).toBe(fresh.items[1]!.fill);
  });

  it('re-samples unlocked pixel fill from a new image while locking position', () => {
    const baseRecipe = scatterRecipe({
      count: 3,
      uri: redUri,
      fill: { basis: 'pixel' },
      rotate: { basis: 'defined', value: 0 },
      size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' }
    });
    const base = generate(parseRecipe(baseRecipe), goldenSeed);
    const next = withBase(
      scatterRecipe({
        count: 3,
        uri: blueUri,
        fill: { basis: 'pixel' },
        rotate: { basis: 'defined', value: 0 },
        size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' }
      }),
      base,
      ['position']
    );
    const locked = generate(next, goldenSeed);
    for (let i = 0; i < 3; i += 1) {
      expect(locked.items[i]!.x).toBe(base.items[i]!.x);
      expect(locked.items[i]!.y).toBe(base.items[i]!.y);
      expect(locked.items[i]!.fill).toBe('#2850c8');
      expect(base.items[i]!.fill).toBe('#c82828');
    }
  });

  it('is deterministic: same recipe + seed + base → identical scene', () => {
    const recipeJson = scatterRecipe({ count: 4 });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    const withLock = withBase(recipeJson, base, ['position', 'size']);
    const a = generate(withLock, 'det');
    const b = generate(withLock, 'det');
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('rejects base on older engines', () => {
    const recipeJson = scatterRecipe({ count: 2 });
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    const withLock = withBase(recipeJson, base, ['position']);
    for (const pin of historicalPins) {
      expect(() => generate(withLock, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support base`)
      );
    }
  });

  it('golden: locked position + unlocked palette fill snapshot', async () => {
    const recipeJson = scatterRecipe({ count: 6 });
    const base = generate(parseRecipe(recipeJson), goldenSeed, '2.2.0');
    const scene = generate(withBase(recipeJson, base, ['position']), 'locked-pos', '2.2.0');
    expect(scene.engineVersion).toBe('2.2.0');
    const currentBase = generate(parseRecipe(recipeJson), goldenSeed);
    const current = generate(withBase(recipeJson, currentBase, ['position']), 'locked-pos');
    expect(current.engineVersion).toBe(ENGINE_VERSION);
    expect(current.items).toEqual(scene.items);
    expect(renderSvg(current)).toBe(renderSvg(scene));
    await expect(JSON.stringify(scene, null, 2)).toMatchFileSnapshot(
      join(import.meta.dirname, '__goldens__', 'v1', 'trait-lock-position.scene.json')
    );
    await expect(renderSvg(scene)).toMatchFileSnapshot(
      join(import.meta.dirname, '__goldens__', 'v1', 'trait-lock-position.svg')
    );
  });
});

describe('recipe.base.rollId boundary resolution', () => {
  it('loads a stored roll scene and matches the inline base.scene result', () => {
    const recipeJson = scatterRecipe({ count: 4, fill: { basis: 'random' } });
    const stored = generate(parseRecipe(recipeJson), goldenSeed);
    const resolved = resolveRecipeBase(
      { ...recipeJson, base: { rollId: 'roll-source', lock: ['position'] } },
      (rollId) => (rollId === 'roll-source' ? stored : null)
    );
    const inline = parseRecipe({
      ...recipeJson,
      base: { scene: stored, lock: ['position'] }
    });
    const fromRoll = generate(parseRecipe(resolved), 'target-seed');
    const fromInline = generate(inline, 'target-seed');
    expect(fromRoll).toEqual(fromInline);
    expect(fromRoll.items.map((item) => [item.x, item.y])).toEqual(
      stored.items.map((item) => [item.x, item.y])
    );
    expect(fromRoll.items.map((item) => item.fill)).not.toEqual(stored.items.map((item) => item.fill));
  });

  it('rejects both scene and rollId, and an empty rollId', () => {
    const scene = generate(parseRecipe(scatterRecipe({ count: 1 })), goldenSeed);
    expect(() =>
      resolveRecipeBase(
        {
          ...scatterRecipe({ count: 1 }),
          base: { scene, rollId: 'roll-source', lock: ['position'] }
        },
        () => scene
      )
    ).toThrow(/exactly one of .*scene.*rollId/);
    expect(() =>
      resolveRecipeBase(
        { ...scatterRecipe({ count: 1 }), base: { rollId: '  ', lock: ['position'] } },
        () => scene
      )
    ).toThrow(/non-empty/);
  });

  it('rejects a roll with no stored scene and surfaces a missing-roll lookup', () => {
    expect(() =>
      resolveRecipeBase(
        { ...scatterRecipe({ count: 1 }), base: { rollId: 'old-roll', lock: ['position'] } },
        () => null
      )
    ).toThrow(/has no stored scene.*2\.2\.0/);
    expect(() =>
      resolveRecipeBase(
        { ...scatterRecipe({ count: 1 }), base: { rollId: 'missing', lock: ['position'] } },
        () => {
          throw new Error('no roll with id "missing"');
        }
      )
    ).toThrow(/no roll with id/);
  });

  it('still rejects resolved base on a pre-2.2.0 pin', () => {
    const stored = generate(parseRecipe(scatterRecipe({ count: 2 })), goldenSeed);
    const resolved = resolveRecipeBase(
      { ...scatterRecipe({ count: 2 }), base: { rollId: 'roll-source', lock: ['position'] } },
      () => stored
    ) as Record<string, unknown>;
    const recipe = parseRecipe(resolved);
    expect(() => generate(recipe, goldenSeed, '2.1.0')).toThrow(/engine 2\.1\.0 does not support base/);
  });
});

describe('CLI roll --base / sequence --chain-base', () => {
  it('rolls with --base --lock and writes --scene-out', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trait-lock-cli-'));
    const recipePath = join(dir, 'recipe.json');
    const basePath = join(dir, 'base.scene.json');
    const sceneOut = join(dir, 'out.scene.json');
    const recipeJson = scatterRecipe({ count: 3 });
    writeFileSync(recipePath, JSON.stringify(recipeJson));
    const base = generate(parseRecipe(recipeJson), goldenSeed);
    writeFileSync(basePath, JSON.stringify(base));
    const { stdout, stderr } = await run(
      tsx,
      [
        cli,
        'roll',
        recipePath,
        '-s',
        'cli-lock',
        '-f',
        'none',
        '--base',
        basePath,
        '--lock',
        'position',
        '--scene-out',
        sceneOut
      ],
      { cwd: packageRoot }
    );
    expect(stderr).toBe('');
    const line = JSON.parse(stdout.trim()) as { sceneOut: string; items: number };
    expect(line.items).toBe(3);
    const out = JSON.parse((await import('node:fs')).readFileSync(sceneOut, 'utf8')) as Scene;
    expect(out.items[0]!.x).toBe(base.items[0]!.x);
    expect(out.items[0]!.fill).not.toBe(base.items[0]!.fill);
  });

  it('chains sequence frames with --chain-base first --lock position', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trait-lock-seq-'));
    const frames = join(dir, 'frames');
    mkdirSync(frames);
    const red = Buffer.from(solidUri(200, 40, 40).slice('data:image/png;base64,'.length), 'base64');
    const blue = Buffer.from(solidUri(40, 80, 200).slice('data:image/png;base64,'.length), 'base64');
    writeFileSync(join(frames, '000.png'), red);
    writeFileSync(join(frames, '001.png'), blue);
    const recipePath = join(dir, 'recipe.json');
    writeFileSync(
      recipePath,
      JSON.stringify(
        scatterRecipe({
          count: 4,
          uri: redUri,
          fill: { basis: 'pixel' },
          rotate: { basis: 'defined', value: 0 },
          size: { min: 12, max: 12, format: 'percent', basis: 'canvas-width' }
        })
      )
    );
    const out = join(dir, 'out');
    const { code, stderr, stdout } = await run(
      tsx,
      [
        cli,
        'sequence',
        frames,
        recipePath,
        '--engine',
        '2.2.0',
        '-s',
        'seq-lock',
        '--chain-base',
        'first',
        '--lock',
        'position',
        '-o',
        out
      ],
      { cwd: packageRoot }
    ).then(
      (ok) => ({ code: 0, ...ok }),
      (error: { code?: number; stderr?: string; stdout?: string }) => ({
        code: error.code ?? 1,
        stderr: error.stderr ?? '',
        stdout: error.stdout ?? ''
      })
    );
    expect(stderr, stdout).toBe('');
    expect(code).toBe(0);
    const { runSequenceFromFrames } = await import('../src/sequence/run-sequence.js');
    const recipe = parseRecipe(JSON.parse((await import('node:fs')).readFileSync(recipePath, 'utf8')));
    // Re-run in-process to assert scenes (CLI does not write scenes).
    const result = runSequenceFromFrames({
      frames: [
        { bytes: red, label: '000.png' },
        { bytes: blue, label: '001.png' }
      ],
      recipe,
      seed: 'seq-lock',
      engineVersion: '2.2.0',
      layer: 0,
      fps: 12,
      input: 'png-directory',
      sourceFrameCount: 2,
      truncated: false,
      chainBase: 'first',
      lock: ['position']
    });
    expect(result.scenes).toHaveLength(2);
    for (let i = 0; i < 4; i += 1) {
      expect(result.scenes[1]!.items[i]!.x).toBe(result.scenes[0]!.items[i]!.x);
      expect(result.scenes[1]!.items[i]!.y).toBe(result.scenes[0]!.items[i]!.y);
      expect(result.scenes[1]!.items[i]!.fill).not.toBe(result.scenes[0]!.items[i]!.fill);
    }
  });
});

describe('recipe.base validation', () => {
  it('requires lock when base is present', () => {
    expect(() =>
      parseRecipe({
        ...scatterRecipe({ count: 1 }),
        base: { scene: generate(parseRecipe(scatterRecipe({ count: 1 })), 's'), lock: [] }
      })
    ).toThrow(RecipeError);
  });
});
