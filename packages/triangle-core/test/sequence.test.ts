import { execFile, spawnSync } from 'node:child_process';
import { createHash, randomFillSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { decodePngDataUri, MAX_PNG_DECODED_BYTES, MAX_PNG_EDGE } from '../src/image/png-data-uri.js';
import { ENGINE_VERSION, parseRecipe } from '../src/index.js';
import type { Scene } from '../src/scene.js';
import { fitPngBytes } from '../src/sequence/fit-png.js';
import { FFMPEG_MISSING_MESSAGE } from '../src/sequence/frame-source.js';
import { runSequence, runSequenceFromFrames, type SequenceManifest } from '../src/sequence/run-sequence.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const retryRecipe = join(packageRoot, 'fixtures', 'recipes', 'v1', 'placement-retry-subject.json');

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function solidPng(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
  deflateLevel = 9
): Buffer {
  const png = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    png.data[offset] = rgba[0];
    png.data[offset + 1] = rgba[1];
    png.data[offset + 2] = rgba[2];
    png.data[offset + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel });
}

function noisePng(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  randomFillSync(png.data);
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function pixelRecipe(uri: string) {
  return {
    schemaVersion: 1,
    name: 'sequence-pixel',
    canvas: { width: 48, height: 48, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 8 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#000000'],
          fill: { basis: 'pixel' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          image: { source: { type: 'data-uri', uri }, fit: 'fill' }
        }
      }
    ]
  };
}

function pathWithoutFfmpeg(dir: string): string {
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'node'));
  const rest = (process.env.PATH ?? '')
    .split(':')
    .filter((entry) => entry.length > 0 && !existsSync(join(entry, 'ffmpeg')));
  return [bin, ...rest].join(':');
}

async function triangle(args: string[], env?: NodeJS.ProcessEnv) {
  try {
    const { stdout, stderr } = await run(tsx, [cli, ...args], {
      cwd: packageRoot,
      env: { ...process.env, ...env }
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failed.code ?? 1, stdout: failed.stdout ?? '', stderr: failed.stderr ?? '' };
  }
}

function geometry(scene: Scene) {
  return scene.items.map((item) => ({
    x: item.x,
    y: item.y,
    size: item.size,
    rotation: item.rotation
  }));
}

describe('triangle sequence', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-sequence-'));
  });

  it('downscales frames to the edge limit and the decoded-byte limit', () => {
    const small = solidPng(4, 4, [1, 2, 3, 255]);
    expect(Buffer.compare(fitPngBytes(small, 'small'), small)).toBe(0);

    const wide = solidPng(2000, 8, [255, 0, 0, 255]);
    const fittedWide = fitPngBytes(wide, 'wide');
    const wideImage = PNG.sync.read(fittedWide);
    expect(wideImage.width).toBeLessThanOrEqual(MAX_PNG_EDGE);
    expect(wideImage.height).toBeLessThanOrEqual(MAX_PNG_EDGE);
    expect(Math.max(wideImage.width, wideImage.height)).toBeLessThan(2000);
    expect(fittedWide.length).toBeLessThanOrEqual(MAX_PNG_DECODED_BYTES);
    const center = (Math.floor(wideImage.height / 2) * wideImage.width + Math.floor(wideImage.width / 2)) * 4;
    expect([...wideImage.data.subarray(center, center + 4)]).toEqual([255, 0, 0, 255]);

    const noisy = noisePng(400, 400);
    expect(Math.max(400, 400)).toBeLessThanOrEqual(MAX_PNG_EDGE);
    expect(noisy.length).toBeGreaterThan(MAX_PNG_DECODED_BYTES);
    const fittedNoise = fitPngBytes(noisy, 'noise');
    const noiseImage = PNG.sync.read(fittedNoise);
    expect(Math.max(noiseImage.width, noiseImage.height)).toBeLessThan(400);
    expect(noiseImage.width).toBeLessThanOrEqual(MAX_PNG_EDGE);
    expect(noiseImage.height).toBeLessThanOrEqual(MAX_PNG_EDGE);
    expect(fittedNoise.length).toBeLessThanOrEqual(MAX_PNG_DECODED_BYTES);
    expect(() => decodePngDataUri(`data:image/png;base64,${fittedNoise.toString('base64')}`)).not.toThrow();
  });

  it('renders a PNG directory to ordered frames and a manifest at one pinned engine', async () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(4, 4, [255, 0, 0, 255]);
    const green = solidPng(4, 4, [0, 255, 0, 255]);
    const blue = solidPng(4, 4, [0, 0, 255, 255]);
    writeFileSync(join(frames, 'f10.png'), blue);
    writeFileSync(join(frames, 'f2.png'), green);
    writeFileSync(join(frames, 'f1.png'), red);
    writeFileSync(join(frames, 'note.txt'), 'ignore me');

    const recipePath = join(out, 'recipe.json');
    writeFileSync(recipePath, JSON.stringify(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`)));
    const rendered = join(out, 'rendered');
    const dbPath = join(out, 'should-not-exist.sqlite');

    const result = await triangle(
      [
        '--db',
        dbPath,
        'sequence',
        frames,
        recipePath,
        '--engine',
        '1.4.0',
        '--seed',
        'lock',
        '--fps',
        '8',
        '--out',
        rendered
      ],
      { PATH: pathWithoutFfmpeg(out) }
    );

    expect(result.code, result.stderr).toBe(0);
    expect(existsSync(dbPath)).toBe(false);
    const summary = JSON.parse(result.stdout) as {
      seed: string;
      engineVersion: string;
      fps: number;
      frameCount: number;
      truncated: boolean;
      manifest: string;
    };
    expect(summary).toMatchObject({
      seed: 'lock',
      engineVersion: '1.4.0',
      fps: 8,
      frameCount: 3,
      truncated: false
    });
    expect(summary.engineVersion).not.toBe(ENGINE_VERSION);
    expect(ENGINE_VERSION).not.toBe('1.4.0');

    const manifest = JSON.parse(readFileSync(summary.manifest, 'utf8')) as SequenceManifest;
    expect(manifest.sourceFrameHashAlgorithm).toBe('sha256');
    expect(manifest.input).toBe('png-directory');
    expect(manifest.layer).toBe(0);
    expect(manifest.frames.map((frame) => frame.file)).toEqual([
      'frame-0000.png',
      'frame-0001.png',
      'frame-0002.png'
    ]);
    expect(manifest.frames.map((frame) => frame.sourceFrameHash)).toEqual([
      sha256(red),
      sha256(green),
      sha256(blue)
    ]);
    for (const frame of manifest.frames) {
      expect(frame.seed).toBe('lock');
      expect(frame.engineVersion).toBe('1.4.0');
      expect(frame.fps).toBe(8);
      const png = readFileSync(join(rendered, frame.file));
      expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    }
  });

  it('keeps positions identical across frames and samples a new image on each one', () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    const blue = solidPng(8, 8, [0, 0, 255, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    writeFileSync(join(frames, 'b.png'), blue);
    const recipe = parseRecipe(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`));

    const result = runSequence({
      framesPath: frames,
      recipe,
      seed: 'lock',
      engineVersion: '1.4.0',
      layer: 0,
      fps: 12,
      maxFrames: 240,
      outDir: join(out, 'rendered')
    });

    expect(result.scenes).toHaveLength(2);
    expect(result.scenes[0]?.engineVersion).toBe('1.4.0');
    expect(result.scenes[1]?.engineVersion).toBe('1.4.0');
    expect(geometry(result.scenes[0] as Scene)).toEqual(geometry(result.scenes[1] as Scene));
    expect(result.scenes[0]?.items.map((item) => item.fill)).not.toEqual(
      result.scenes[1]?.items.map((item) => item.fill)
    );
    expect(
      result.manifest.frames.every((frame) => frame.seed === 'lock' && frame.engineVersion === '1.4.0')
    ).toBe(true);
  });

  it('defaults to stable and matches explicit stable byte for byte', () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    writeFileSync(join(frames, 'b.png'), solidPng(8, 8, [0, 0, 255, 255]));
    const recipe = parseRecipe(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`));
    const base = {
      framesPath: frames,
      recipe,
      seed: 'lock',
      engineVersion: '1.4.0',
      layer: 0,
      fps: 12,
      maxFrames: 240
    };

    const implicit = runSequence({ ...base, outDir: join(out, 'implicit') });
    const explicit = runSequence({ ...base, outDir: join(out, 'explicit'), seedMode: 'stable' });

    expect(implicit.manifest.seedMode).toBeUndefined();
    expect(explicit.manifest.seedMode).toBeUndefined();
    expect(geometry(implicit.scenes[0] as Scene)).toEqual(geometry(implicit.scenes[1] as Scene));
    expect(implicit.framePngs).toEqual(explicit.framePngs);
    expect(readFileSync(implicit.manifestPath)).toEqual(readFileSync(explicit.manifestPath));
  });

  it('boil re-rolls geometry per frame and is deterministic across runs', () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    writeFileSync(join(frames, 'b.png'), solidPng(8, 8, [0, 0, 255, 255]));
    const recipe = parseRecipe(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`));
    const base = {
      framesPath: frames,
      recipe,
      seed: 'lock',
      engineVersion: '1.4.0',
      layer: 0,
      fps: 12,
      maxFrames: 240,
      seedMode: 'boil' as const
    };

    const first = runSequence({ ...base, outDir: join(out, 'first') });
    const second = runSequence({ ...base, outDir: join(out, 'second') });

    expect(geometry(first.scenes[0] as Scene)).not.toEqual(geometry(first.scenes[1] as Scene));
    expect(first.manifest.seed).toBe('lock');
    expect(first.manifest.seedMode).toBe('boil');
    expect(first.manifest.frames.map((frame) => frame.seed)).toEqual(['lock:boil:0', 'lock:boil:1']);
    expect(second.framePngs).toEqual(first.framePngs);
    expect(readFileSync(second.manifestPath, 'utf8')).toBe(readFileSync(first.manifestPath, 'utf8'));
  });

  it('refuses boil together with chain-base or lock', () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(2, 2, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    const recipe = parseRecipe(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`));
    const base = {
      framesPath: frames,
      recipe,
      seed: 'lock',
      engineVersion: '1.4.0',
      layer: 0,
      fps: 12,
      maxFrames: 240,
      outDir: join(out, 'guarded'),
      seedMode: 'boil' as const
    };

    expect(() => runSequence({ ...base, chainBase: 'first', lock: ['position'] })).toThrow(
      /--seed-mode boil cannot be combined with --chain-base\/--lock/
    );
    expect(() => runSequence({ ...base, lock: ['position'] })).toThrow(
      /--seed-mode boil cannot be combined with --chain-base\/--lock/
    );
  });

  it('CLI writes seedMode boil and rejects an invalid mode', async () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    writeFileSync(join(frames, 'b.png'), solidPng(8, 8, [0, 0, 255, 255]));
    const recipePath = join(out, 'recipe.json');
    writeFileSync(recipePath, JSON.stringify(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`)));
    const rendered = join(out, 'boil');

    const boiled = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '1.4.0',
      '--seed',
      'lock',
      '--seed-mode',
      'boil',
      '--out',
      rendered
    ]);
    expect(boiled.code, boiled.stderr).toBe(0);
    const summary = JSON.parse(boiled.stdout) as { seedMode: string; seed: string };
    expect(summary).toMatchObject({ seedMode: 'boil', seed: 'lock' });
    const manifest = JSON.parse(readFileSync(join(rendered, 'sequence.json'), 'utf8')) as SequenceManifest;
    expect(manifest.seedMode).toBe('boil');
    expect(manifest.frames.map((frame) => frame.seed)).toEqual(['lock:boil:0', 'lock:boil:1']);

    const invalid = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '1.4.0',
      '--seed',
      'lock',
      '--seed-mode',
      'wobble',
      '--out',
      join(out, 'invalid')
    ]);
    expect(invalid.code).toBe(1);
    expect(invalid.stderr).toMatch(/expected stable or boil/);
    expect(existsSync(join(out, 'invalid', 'sequence.json'))).toBe(false);
  });

  it('caps a directory at --max-frames and rejects a cap above 240', async () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(2, 2, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'f1.png'), red);
    writeFileSync(join(frames, 'f2.png'), solidPng(2, 2, [0, 255, 0, 255]));
    writeFileSync(join(frames, 'f10.png'), solidPng(2, 2, [0, 0, 255, 255]));
    const recipePath = join(out, 'recipe.json');
    writeFileSync(recipePath, JSON.stringify(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`)));
    const rendered = join(out, 'rendered');

    const capped = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '1.4.0',
      '--seed',
      'lock',
      '--max-frames',
      '2',
      '--out',
      rendered
    ]);
    expect(capped.code, capped.stderr).toBe(0);
    const summary = JSON.parse(capped.stdout) as {
      frameCount: number;
      sourceFrameCount: number;
      truncated: boolean;
      fps: number;
    };
    expect(summary).toMatchObject({ frameCount: 2, sourceFrameCount: 3, truncated: true, fps: 12 });
    const manifest = JSON.parse(readFileSync(join(rendered, 'sequence.json'), 'utf8')) as SequenceManifest;
    expect(manifest.frames.map((frame) => frame.sourceFrameHash)).toEqual([
      sha256(red),
      sha256(readFileSync(join(frames, 'f2.png')))
    ]);

    const over = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '1.4.0',
      '--seed',
      'lock',
      '--max-frames',
      '241',
      '--out',
      join(out, 'over')
    ]);
    expect(over.code).toBe(1);
    expect(over.stderr).toMatch(/240/);
    expect(existsSync(join(out, 'over', 'sequence.json'))).toBe(false);
  });

  it('refuses placement action retry on any layer', async () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    writeFileSync(join(frames, 'a.png'), solidPng(2, 2, [0, 0, 0, 255]));
    const rendered = join(out, 'rendered');

    const result = await triangle([
      'sequence',
      frames,
      retryRecipe,
      '--engine',
      '2.1.0',
      '--seed',
      'lock',
      '--out',
      rendered
    ]);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/retry/);
    expect(result.stderr).toMatch(/not stable across frames/);
    expect(existsSync(join(rendered, 'sequence.json'))).toBe(false);
    expect(existsSync(join(rendered, 'frame-0000.png'))).toBe(false);

    const red = solidPng(2, 2, [255, 0, 0, 255]);
    const uri = `data:image/png;base64,${red.toString('base64')}`;
    const base = pixelRecipe(uri);
    const otherLayer = {
      ...base,
      layers: [
        base.layers[0],
        {
          designs: {
            layout: { style: 'random', count: 4 },
            size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
            palette: ['#000000'],
            fill: { basis: 'defined', color: '#ffffff' },
            stroke: { basis: 'none' },
            rotate: { basis: 'defined', value: 0 },
            image: { source: { type: 'data-uri', uri }, fit: 'fill' },
            placement: {
              when: { match: { type: 'color', color: '#ffffff', tolerance: 0 } },
              action: 'retry'
            }
          }
        }
      ]
    };
    const recipePath = join(out, 'retry-layer-1.json');
    writeFileSync(recipePath, JSON.stringify(otherLayer));
    const second = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '2.1.0',
      '--seed',
      'lock',
      '--layer',
      '0',
      '--out',
      join(out, 'second')
    ]);
    expect(second.code).toBe(1);
    expect(second.stderr).toMatch(/retry/);
    expect(second.stderr).toMatch(/layer 1/);
  });

  it('errors when ffmpeg is missing for a video or GIF and still accepts a PNG directory', async () => {
    const clip = join(out, 'clip.gif');
    writeFileSync(clip, 'not a gif');
    const red = solidPng(2, 2, [255, 0, 0, 255]);
    const recipePath = join(out, 'recipe.json');
    writeFileSync(recipePath, JSON.stringify(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`)));
    const env = { PATH: pathWithoutFfmpeg(out) };

    const missing = await triangle(
      ['sequence', clip, recipePath, '--engine', '1.4.0', '--seed', 'lock', '--out', join(out, 'gif')],
      env
    );
    expect(missing.code).toBe(1);
    expect(missing.stderr).toContain(FFMPEG_MISSING_MESSAGE);
    expect(existsSync(join(out, 'gif', 'sequence.json'))).toBe(false);
    expect(spawnSync('ffmpeg', ['-version'], { env: { ...process.env, PATH: env.PATH } }).error).toBeTruthy();
  });

  it('requires an exact engine and does not fall back to the latest', async () => {
    const frames = join(out, 'frames');
    mkdirSync(frames);
    const red = solidPng(2, 2, [255, 0, 0, 255]);
    writeFileSync(join(frames, 'a.png'), red);
    const recipePath = join(out, 'recipe.json');
    writeFileSync(recipePath, JSON.stringify(pixelRecipe(`data:image/png;base64,${red.toString('base64')}`)));

    const omitted = await triangle([
      'sequence',
      frames,
      recipePath,
      '--seed',
      'lock',
      '--out',
      join(out, 'omit')
    ]);
    expect(omitted.code).not.toBe(0);
    expect(omitted.stderr).toMatch(/engine/i);
    expect(existsSync(join(out, 'omit', 'sequence.json'))).toBe(false);

    const unknown = await triangle([
      'sequence',
      frames,
      recipePath,
      '--engine',
      '9.9.9',
      '--seed',
      'lock',
      '--out',
      join(out, 'unknown')
    ]);
    expect(unknown.code).toBe(1);
    expect(unknown.stderr).toMatch(/9\.9\.9/);
    expect(unknown.stderr).toMatch(/not retained/);
    expect(existsSync(join(out, 'unknown', 'sequence.json'))).toBe(false);
  });
});

describe('runSequenceFromFrames multi-layer inject', () => {
  it('replaces designs.image on every listed layer with the current frame', () => {
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    const blue = solidPng(8, 8, [0, 0, 255, 255]);
    const uri = `data:image/png;base64,${red.toString('base64')}`;
    const recipe = parseRecipe({
      schemaVersion: 1,
      name: 'sequence-multi',
      canvas: { width: 64, height: 64, background: '#111111' },
      layers: [
        {
          designs: {
            layout: { style: 'tessellate', columns: 2 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri } }
          }
        },
        {
          opacity: 0.5,
          blend: 'multiply',
          designs: {
            layout: { style: 'tessellate', columns: 2 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri } }
          }
        }
      ]
    });
    const fillsFor = (layer: number, scene: Scene | undefined) =>
      scene?.items.filter((item) => item.layer === layer).map((item) => item.fill);
    const onlyFirst = runSequenceFromFrames({
      frames: [{ bytes: blue, label: 'blue' }],
      recipe,
      seed: 'multi',
      engineVersion: ENGINE_VERSION,
      layer: 0,
      fps: 12,
      input: 'inline',
      sourceFrameCount: 1,
      truncated: false
    });
    const both = runSequenceFromFrames({
      frames: [{ bytes: blue, label: 'blue' }],
      recipe,
      seed: 'multi',
      engineVersion: ENGINE_VERSION,
      layer: 0,
      layers: [0, 1],
      fps: 12,
      input: 'inline',
      sourceFrameCount: 1,
      truncated: false
    });
    expect(fillsFor(1, onlyFirst.scenes[0])).not.toEqual(fillsFor(1, both.scenes[0]));
    expect(fillsFor(0, both.scenes[0])).toEqual(fillsFor(1, both.scenes[0]));
  });

  it('lets mapRecipe rewrite the recipe after each frame image is injected', () => {
    const red = solidPng(8, 8, [255, 0, 0, 255]);
    const uri = `data:image/png;base64,${red.toString('base64')}`;
    const recipe = parseRecipe({
      schemaVersion: 1,
      name: 'sequence-map',
      canvas: { width: 64, height: 64, background: '#111111' },
      layers: [
        {
          opacity: 1,
          designs: {
            layout: { style: 'tessellate', columns: 2 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'pixel' },
            image: { source: { type: 'data-uri', uri } }
          }
        }
      ]
    });
    const mapped = runSequenceFromFrames({
      frames: [
        { bytes: red, label: 'a' },
        { bytes: red, label: 'b' }
      ],
      recipe,
      seed: 'map',
      engineVersion: ENGINE_VERSION,
      layer: 0,
      fps: 12,
      input: 'inline',
      sourceFrameCount: 2,
      truncated: false,
      mapRecipe: (current, frameIndex) =>
        parseRecipe({
          ...current,
          layers: current.layers.map((layer) => ({
            ...layer,
            opacity: frameIndex === 0 ? 1 : 0.25
          }))
        })
    });
    expect(mapped.framePngs[0]?.equals(mapped.framePngs[1]!)).toBe(false);
  });
});
