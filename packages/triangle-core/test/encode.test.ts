import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { FFMPEG_ENCODE_MISSING_MESSAGE } from '../src/sequence/encode.js';
import type { SequenceManifest } from '../src/sequence/run-sequence.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const goldenHashPath = join(packageRoot, 'test', '__goldens__', 'encode', 'tiny-2frame.gif.sha256');

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function solidPng(width: number, height: number, rgba: readonly [number, number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    png.data[offset] = rgba[0];
    png.data[offset + 1] = rgba[1];
    png.data[offset + 2] = rgba[2];
    png.data[offset + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function writeSequence(
  dir: string,
  frames: Buffer[],
  options: { fps?: number; frameCount?: number; emptyFrames?: boolean } = {}
): void {
  mkdirSync(dir, { recursive: true });
  const fps = options.fps ?? 12;
  const records = frames.map((bytes, index) => {
    const file = `frame-${String(index).padStart(4, '0')}.png`;
    writeFileSync(join(dir, file), bytes);
    return {
      index,
      seed: 'encode-test',
      engineVersion: '2.1.0',
      fps,
      sourceFrameHash: sha256(bytes),
      file
    };
  });
  const frameCount = options.frameCount ?? records.length;
  const manifest: SequenceManifest = {
    seed: 'encode-test',
    engineVersion: '2.1.0',
    fps,
    layer: 0,
    input: 'png-directory',
    frameCount,
    sourceFrameCount: frames.length,
    truncated: false,
    sourceFrameHashAlgorithm: 'sha256',
    frames: options.emptyFrames ? [] : records
  };
  writeFileSync(join(dir, 'sequence.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

function pathWithoutFfmpeg(dir: string): string {
  const bin = join(dir, 'bin');
  mkdirSync(bin, { recursive: true });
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

/** Count Graphic Control Extensions and read the first delay (centiseconds). */
function gifTiming(bytes: Buffer): { frameCount: number; delayCs: number } {
  expect(bytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  let offset = 13;
  const packed = bytes[10]!;
  if (packed & 0x80) {
    const tableSize = 3 * 2 ** ((packed & 0x07) + 1);
    offset += tableSize;
  }
  let frameCount = 0;
  let delayCs = 0;
  while (offset < bytes.length) {
    const marker = bytes[offset]!;
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      const label = bytes[offset + 1]!;
      if (label === 0xf9) {
        const delay = bytes[offset + 4]! | (bytes[offset + 5]! << 8);
        if (frameCount === 0) delayCs = delay;
        frameCount += 1;
        offset += 8;
        continue;
      }
      offset += 2;
      while (offset < bytes.length) {
        const size = bytes[offset]!;
        offset += 1;
        if (size === 0) break;
        offset += size;
      }
      continue;
    }
    if (marker === 0x2c) {
      const localPacked = bytes[offset + 9]!;
      offset += 10;
      if (localPacked & 0x80) {
        offset += 3 * 2 ** ((localPacked & 0x07) + 1);
      }
      offset += 1;
      while (offset < bytes.length) {
        const size = bytes[offset]!;
        offset += 1;
        if (size === 0) break;
        offset += size;
      }
      continue;
    }
    break;
  }
  return { frameCount, delayCs };
}

function gifSize(bytes: Buffer): { width: number; height: number } {
  return { width: bytes[6]! | (bytes[7]! << 8), height: bytes[8]! | (bytes[9]! << 8) };
}

function ffmpegAvailable(): boolean {
  return !spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).error;
}

function probeVideoSize(path: string): { width: number; height: number } {
  const probed = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path],
    { encoding: 'utf8' }
  );
  expect(probed.status, probed.stderr).toBe(0);
  const [width, height] = probed.stdout
    .trim()
    .split(',')
    .map((part) => Number(part));
  return { width: width!, height: height! };
}

describe('triangle encode', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-encode-'));
  });

  it('writes a 2-frame GIF whose frame count and fps match the manifest', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(4, 4, [255, 0, 0, 255]), solidPng(4, 4, [0, 255, 0, 255])]);

    const result = await triangle(['encode', sequence, '--gif']);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as {
      gif: string;
      fps: number;
      frameCount: number;
      format: string[];
    };
    expect(summary).toMatchObject({ fps: 12, frameCount: 2, format: ['gif'] });
    expect(existsSync(summary.gif)).toBe(true);

    const gif = readFileSync(summary.gif);
    const timing = gifTiming(gif);
    expect(timing.frameCount).toBe(2);
    expect(timing.delayCs).toBe(Math.round(1000 / 12 / 10));
  });

  it('is byte-identical across runs and matches the checked-in golden hash', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(4, 4, [255, 0, 0, 255]), solidPng(4, 4, [0, 0, 255, 255])]);

    const first = await triangle(['encode', sequence, '--gif', '-o', join(out, 'a')]);
    const second = await triangle(['encode', sequence, '--gif', '-o', join(out, 'b')]);
    expect(first.code, first.stderr).toBe(0);
    expect(second.code, second.stderr).toBe(0);
    const a = readFileSync(join(out, 'a', 'sequence.gif'));
    const b = readFileSync(join(out, 'b', 'sequence.gif'));
    expect(sha256(a)).toBe(sha256(b));
    expect(sha256(a)).toBe(readFileSync(goldenHashPath, 'utf8').trim());
  });

  it('writes a ping-pong GIF in forward then backward order without rewriting the sequence', async () => {
    const sequence = join(out, 'sequence');
    const frames = [
      solidPng(4, 4, [255, 0, 0, 255]),
      solidPng(4, 4, [0, 255, 0, 255]),
      solidPng(4, 4, [0, 0, 255, 255]),
      solidPng(4, 4, [255, 255, 255, 255])
    ];
    writeSequence(sequence, frames, { fps: 12 });
    const before = readFileSync(join(sequence, 'sequence.json'), 'utf8');

    const result = await triangle(['encode', sequence, '--gif', '--ping-pong', '-o', join(out, 'ping-pong')]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as { frameCount: number; gif: string };
    expect(summary.frameCount).toBe(6);

    // 4 frames play 0,1,2,3,2,1: endpoints are not repeated.
    const gif = readFileSync(summary.gif);
    expect(gifTiming(gif).frameCount).toBe(6);

    // A plain encode of the physically reordered frames must produce the same GIF.
    const reordered = join(out, 'reordered');
    writeSequence(reordered, [frames[0]!, frames[1]!, frames[2]!, frames[3]!, frames[2]!, frames[1]!], {
      fps: 12
    });
    const plain = await triangle(['encode', reordered, '--gif']);
    expect(plain.code, plain.stderr).toBe(0);
    expect(sha256(gif)).toBe(sha256(readFileSync(join(reordered, 'sequence.gif'))));

    // Encoding never rewrites the manifest or the source PNGs.
    expect(readFileSync(join(sequence, 'sequence.json'), 'utf8')).toBe(before);
  });

  it('writes a GIF with no ffmpeg on PATH', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(2, 2, [10, 20, 30, 255]), solidPng(2, 2, [40, 50, 60, 255])]);
    const env = { PATH: pathWithoutFfmpeg(out) };
    expect(spawnSync('ffmpeg', ['-version'], { env: { ...process.env, PATH: env.PATH } }).error).toBeTruthy();

    const result = await triangle(['encode', sequence, '--gif', '-o', join(out, 'gif-only')], env);
    expect(result.code, result.stderr).toBe(0);
    expect(existsSync(join(out, 'gif-only', 'sequence.gif'))).toBe(true);
    expect(existsSync(join(out, 'gif-only', 'sequence.mp4'))).toBe(false);
  });

  it('errors clearly when --mp4 is set and ffmpeg is missing, with no partial file', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(2, 2, [1, 2, 3, 255]), solidPng(2, 2, [4, 5, 6, 255])]);
    const dest = join(out, 'mp4-missing');
    const env = { PATH: pathWithoutFfmpeg(out) };

    const result = await triangle(['encode', sequence, '--mp4', '-o', dest], env);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(FFMPEG_ENCODE_MISSING_MESSAGE);
    expect(existsSync(join(dest, 'sequence.mp4'))).toBe(false);
    expect(existsSync(join(dest, 'sequence.mp4.partial'))).toBe(false);
  });

  it.runIf(ffmpegAvailable())('writes an MP4 when ffmpeg is present', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(4, 4, [255, 0, 0, 255]), solidPng(4, 4, [0, 255, 0, 255])]);
    const dest = join(out, 'with-mp4');

    const result = await triangle(['encode', sequence, '--gif', '--mp4', '-o', dest]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as { gif: string; mp4: string; format: string[] };
    expect(summary.format).toEqual(['gif', 'mp4']);
    expect(existsSync(summary.gif)).toBe(true);
    expect(existsSync(summary.mp4)).toBe(true);
    expect(readFileSync(summary.mp4).byteLength).toBeGreaterThan(32);
  });

  it('errors with no output for a missing manifest, missing frame, empty frames, or no flags', async () => {
    const emptyDir = join(out, 'empty');
    mkdirSync(emptyDir);
    const noManifest = await triangle(['encode', emptyDir, '--gif']);
    expect(noManifest.code).toBe(1);
    expect(noManifest.stderr).toMatch(/sequence\.json/);
    expect(existsSync(join(emptyDir, 'sequence.gif'))).toBe(false);

    const missingFrame = join(out, 'missing-frame');
    writeSequence(missingFrame, [solidPng(2, 2, [1, 1, 1, 255]), solidPng(2, 2, [2, 2, 2, 255])]);
    const manifest = JSON.parse(
      readFileSync(join(missingFrame, 'sequence.json'), 'utf8')
    ) as SequenceManifest;
    manifest.frames[1]!.file = 'frame-9999.png';
    writeFileSync(join(missingFrame, 'sequence.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const missing = await triangle(['encode', missingFrame, '--gif']);
    expect(missing.code).toBe(1);
    expect(missing.stderr).toMatch(/missing frame/);
    expect(existsSync(join(missingFrame, 'sequence.gif'))).toBe(false);

    const emptyFrames = join(out, 'empty-frames');
    writeSequence(emptyFrames, [solidPng(2, 2, [1, 1, 1, 255])], { emptyFrames: true, frameCount: 0 });
    const empty = await triangle(['encode', emptyFrames, '--gif']);
    expect(empty.code).toBe(1);
    expect(empty.stderr).toMatch(/no frames/);
    expect(existsSync(join(emptyFrames, 'sequence.gif'))).toBe(false);

    const noFlags = join(out, 'no-flags');
    writeSequence(noFlags, [solidPng(2, 2, [9, 9, 9, 255]), solidPng(2, 2, [8, 8, 8, 255])]);
    const flags = await triangle(['encode', noFlags]);
    expect(flags.code).toBe(1);
    expect(flags.stderr).toMatch(/--gif|--mp4/);
    expect(existsSync(join(noFlags, 'sequence.gif'))).toBe(false);
    expect(existsSync(join(noFlags, 'sequence.mp4'))).toBe(false);
  });

  it('lets --fps override timing without rewriting sequence.json', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, [solidPng(2, 2, [255, 0, 0, 255]), solidPng(2, 2, [0, 255, 0, 255])], {
      fps: 12
    });
    const before = readFileSync(join(sequence, 'sequence.json'), 'utf8');

    const result = await triangle(['encode', sequence, '--gif', '--fps', '8', '-o', join(out, 'fps')]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as { fps: number };
    expect(summary.fps).toBe(8);
    expect(readFileSync(join(sequence, 'sequence.json'), 'utf8')).toBe(before);
    const timing = gifTiming(readFileSync(join(out, 'fps', 'sequence.gif')));
    expect(timing.delayCs).toBe(Math.round(1000 / 8 / 10));
  });

  it('produces a different GIF when --dither is set', async () => {
    const sequence = join(out, 'sequence');
    // Many unique colors so quantization to 256 leaves residual error for dither to spread.
    const noisy = new PNG({ width: 32, height: 32 });
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const offset = (y * 32 + x) * 4;
        noisy.data[offset] = (x * 37 + y * 17) % 256;
        noisy.data[offset + 1] = (x * 11 + y * 53) % 256;
        noisy.data[offset + 2] = (x * 29 + y * 7) % 256;
        noisy.data[offset + 3] = 255;
      }
    }
    const frame = PNG.sync.write(noisy, { deflateLevel: 9 });
    writeSequence(sequence, [frame, frame]);

    const plain = await triangle(['encode', sequence, '--gif', '-o', join(out, 'plain')]);
    const dithered = await triangle(['encode', sequence, '--gif', '--dither', '-o', join(out, 'dither')]);
    expect(plain.code, plain.stderr).toBe(0);
    expect(dithered.code, dithered.stderr).toBe(0);
    expect(sha256(readFileSync(join(out, 'plain', 'sequence.gif')))).not.toBe(
      sha256(readFileSync(join(out, 'dither', 'sequence.gif')))
    );
  });

  it.runIf(ffmpegAvailable())('keeps odd GIF size and pads MP4 to even dimensions', async () => {
    const sequence = join(out, 'odd');
    writeSequence(sequence, [solidPng(5, 3, [200, 10, 10, 255]), solidPng(5, 3, [10, 200, 10, 255])]);
    const dest = join(out, 'odd-out');

    const result = await triangle(['encode', sequence, '--gif', '--mp4', '-o', dest]);
    expect(result.code, result.stderr).toBe(0);
    const size = gifSize(readFileSync(join(dest, 'sequence.gif')));
    expect(size).toEqual({ width: 5, height: 3 });
    const video = probeVideoSize(join(dest, 'sequence.mp4'));
    expect(video.width % 2).toBe(0);
    expect(video.height % 2).toBe(0);
    expect(video.width).toBe(6);
    expect(video.height).toBe(4);
  });
});
