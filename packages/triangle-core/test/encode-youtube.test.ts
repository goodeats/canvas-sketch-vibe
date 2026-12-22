import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildConcatArgs,
  buildYoutubeMp4Args,
  chooseKeyint,
  FFMPEG_ENCODE_MISSING_MESSAGE,
  MAX_LOOP_REPEATS,
  planLongLoop,
  planLoopRepeats,
  planYoutubeFps
} from '../src/sequence/encode-youtube.js';
import type { SequenceManifest } from '../src/sequence/run-sequence.js';

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');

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

function writeSequence(dir: string, frames: Buffer[], fps = 24): void {
  mkdirSync(dir, { recursive: true });
  const records = frames.map((bytes, index) => {
    const file = `frame-${String(index).padStart(4, '0')}.png`;
    writeFileSync(join(dir, file), bytes);
    return {
      index,
      seed: 'encode-youtube-test',
      engineVersion: '2.1.0',
      fps,
      sourceFrameHash: sha256(bytes),
      file
    };
  });
  const manifest: SequenceManifest = {
    seed: 'encode-youtube-test',
    engineVersion: '2.1.0',
    fps,
    layer: 0,
    input: 'png-directory',
    frameCount: records.length,
    sourceFrameCount: records.length,
    truncated: false,
    sourceFrameHashAlgorithm: 'sha256',
    frames: records
  };
  writeFileSync(join(dir, 'sequence.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

/** Tiny 64x36 frames with a visible per-frame change so hashes can catch a frozen seam. */
function testFrames(count: number): Buffer[] {
  return Array.from({ length: count }, (_, index) =>
    solidPng(64, 36, [(index * 17) % 256, (index * 37 + 40) % 256, (index * 71 + 80) % 256, 255])
  );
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

function ffmpegAvailable(): boolean {
  return !spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).error;
}

function ffprobeAvailable(): boolean {
  return !spawnSync('ffprobe', ['-version'], { encoding: 'utf8' }).error;
}

function libx264Available(): boolean {
  if (!ffmpegAvailable()) return false;
  const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  return `${encoders.stdout}\n${encoders.stderr}`.includes('libx264');
}

function encodeTestReady(): boolean {
  return ffmpegAvailable() && ffprobeAvailable() && libx264Available();
}

interface ProbedStream {
  codec_type: string;
  codec_name: string;
  profile?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  color_space?: string;
  color_primaries?: string;
  color_transfer?: string;
  sample_rate?: string;
  channels?: number;
}

function probeStreams(path: string): ProbedStream[] {
  const probed = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path], {
    encoding: 'utf8'
  });
  expect(probed.status, probed.stderr).toBe(0);
  return (JSON.parse(probed.stdout) as { streams: ProbedStream[] }).streams;
}

function countFrames(path: string): number {
  const probed = spawnSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-count_frames',
      '-show_entries',
      'stream=nb_read_frames',
      '-of',
      'csv=p=0',
      path
    ],
    { encoding: 'utf8' }
  );
  expect(probed.status, probed.stderr).toBe(0);
  return Number(probed.stdout.trim());
}

function countKeyframes(path: string): number {
  const probed = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=key_frame', '-of', 'csv=p=0', path],
    { encoding: 'utf8' }
  );
  expect(probed.status, probed.stderr).toBe(0);
  return probed.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('1')).length;
}

function frameHashes(path: string): string[] {
  const hashed = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-map', '0:v:0', '-f', 'framemd5', '-'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024
  });
  expect(hashed.status, hashed.stderr).toBe(0);
  return hashed.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => line.split(',').at(-1)?.trim() ?? '');
}

describe('chooseKeyint', () => {
  it('uses the largest divisor at or below half the frame rate', () => {
    expect(chooseKeyint(90, 30)).toBe(15);
    expect(chooseKeyint(120, 24)).toBe(12);
    expect(chooseKeyint(24, 24)).toBe(12);
  });

  it('falls back to 1 for a prime frame count that cannot divide the target', () => {
    expect(chooseKeyint(97, 30)).toBe(1);
    expect(chooseKeyint(13, 24)).toBe(1);
  });

  it('handles frame rates below 2 and tiny frame counts', () => {
    expect(chooseKeyint(10, 1)).toBe(1);
    expect(chooseKeyint(10, 0.5)).toBe(1);
    expect(chooseKeyint(10, 1.9)).toBe(1);
    expect(chooseKeyint(1, 30)).toBe(1);
  });

  it('rejects invalid inputs', () => {
    expect(() => chooseKeyint(0, 24)).toThrow(/positive integer/);
    expect(() => chooseKeyint(24, 0)).toThrow(/positive number/);
    expect(() => chooseKeyint(24, Number.NaN)).toThrow(/positive number/);
  });
});

describe('planYoutubeFps', () => {
  it('passes 24 and 30 fps through unchanged', () => {
    expect(planYoutubeFps(24, 48)).toMatchObject({
      outputFps: 24,
      outputFrameCount: 48,
      keyint: 12,
      warnings: []
    });
    expect(planYoutubeFps(30, 90)).toMatchObject({
      outputFps: 30,
      outputFrameCount: 90,
      keyint: 15,
      warnings: []
    });
  });

  it('holds evenly divisible low frame rates to 24 fps', () => {
    const plan = planYoutubeFps(12, 12);
    expect(plan).toMatchObject({ outputFps: 24, outputFrameCount: 24, holdFps: 24, keyint: 12 });
    expect(plan.warnings).toEqual([]);
  });

  it('rejects low frame rates that do not divide into 24 evenly', () => {
    expect(() => planYoutubeFps(10, 24)).toThrow(/below 24/);
    expect(() => planYoutubeFps(18, 24)).toThrow(/below 24/);
    expect(() => planYoutubeFps(16, 24)).toThrow(/below 24/);
  });

  it('warns above 30 fps instead of failing', () => {
    const plan = planYoutubeFps(60, 60);
    expect(plan.outputFps).toBe(60);
    expect(plan.warnings.join(' ')).toMatch(/above 30/);
  });

  it('warns when the key interval is dense', () => {
    const plan = planYoutubeFps(30, 97);
    expect(plan.keyint).toBe(1);
    expect(plan.warnings.join(' ')).toMatch(/dense/);
  });
});

describe('buildYoutubeMp4Args', () => {
  const base = {
    inputPattern: '/tmp/frames/frame-%04d.png',
    outputPath: '/tmp/out/sequence-youtube.mp4.partial',
    frameCount: 90,
    fps: 30
  };

  it('builds the 4K YouTube preset with a closed GOP at the chosen keyint', () => {
    const args = buildYoutubeMp4Args(base);
    const joined = args.join(' ');
    expect(args[args.indexOf('-i') + 1]).toBe(base.inputPattern);
    expect(args[args.indexOf('-c:v') + 1]).toBe('libx264');
    expect(args[args.indexOf('-profile:v') + 1]).toBe('high');
    expect(args[args.indexOf('-level') + 1]).toBe('5.1');
    expect(args[args.indexOf('-pix_fmt') + 1]).toBe('yuv420p');
    expect(args[args.indexOf('-colorspace') + 1]).toBe('bt709');
    expect(args[args.indexOf('-color_primaries') + 1]).toBe('bt709');
    expect(args[args.indexOf('-color_trc') + 1]).toBe('bt709');
    expect(args[args.indexOf('-movflags') + 1]).toBe('+faststart');
    expect(args[args.indexOf('-bf') + 1]).toBe('2');
    expect(args[args.indexOf('-crf') + 1]).toBe('18');
    expect(args[args.indexOf('-maxrate') + 1]).toBe('45M');
    expect(args[args.indexOf('-bufsize') + 1]).toBe('90M');
    expect(args[args.indexOf('-g') + 1]).toBe('15');
    expect(args[args.indexOf('-keyint_min') + 1]).toBe('15');
    expect(args[args.indexOf('-sc_threshold') + 1]).toBe('0');
    expect(joined).toContain('open-gop=0');
    expect(joined).toContain('scenecut=0');
    expect(joined).toContain('colorprim=bt709');
    expect(joined).toContain('transfer=bt709');
    expect(joined).toContain('colormatrix=bt709');
    expect(joined).toContain('scale=out_color_matrix=bt709');
    expect(joined).toContain('pad=ceil(iw/2)*2:ceil(ih/2)*2');
  });

  it('adds the fps hold filter for 12 fps', () => {
    const args = buildYoutubeMp4Args({ ...base, frameCount: 12, fps: 12 });
    const filters = args[args.indexOf('-vf') + 1]!;
    expect(filters.split(',')).toContain('fps=24');
    expect(args[args.indexOf('-g') + 1]).toBe('12');
  });

  it('omits audio args by default and adds silent AAC only when requested', () => {
    expect(buildYoutubeMp4Args(base).join(' ')).not.toContain('anullsrc');
    const withAudio = buildYoutubeMp4Args({ ...base, silentAudio: true });
    const joined = withAudio.join(' ');
    expect(joined).toContain('anullsrc=channel_layout=stereo:sample_rate=48000');
    expect(withAudio[withAudio.indexOf('-c:a') + 1]).toBe('aac');
    expect(withAudio).toContain('-shortest');
  });
});

describe('buildConcatArgs', () => {
  it('uses the concat demuxer and stream copy with faststart', () => {
    const args = buildConcatArgs({
      listPath: '/tmp/list.txt',
      outputPath: '/tmp/out/sequence-youtube-8h.mp4.partial'
    });
    expect(args[args.indexOf('-f') + 1]).toBe('concat');
    expect(args[args.indexOf('-safe') + 1]).toBe('0');
    expect(args[args.indexOf('-c') + 1]).toBe('copy');
    expect(args[args.indexOf('-movflags') + 1]).toBe('+faststart');
    expect(args[args.indexOf('-i') + 1]).toBe('/tmp/list.txt');
  });
});

describe('planLoopRepeats', () => {
  it('rounds hours up to whole repeats', () => {
    expect(planLoopRepeats(1, 10)).toBe(360);
    expect(planLoopRepeats(1, 7)).toBe(515);
    expect(planLoopRepeats(8, 20)).toBe(1440);
  });

  it('rejects zero, negative, NaN and over 12 hours', () => {
    expect(() => planLoopRepeats(0, 10)).toThrow(/above 0/);
    expect(() => planLoopRepeats(-1, 10)).toThrow(/above 0/);
    expect(() => planLoopRepeats(Number.NaN, 10)).toThrow(/above 0/);
    expect(() => planLoopRepeats(13, 10)).toThrow(/at most 12/);
    expect(() => planLoopRepeats(1, 0)).toThrow(/longer than zero/);
  });

  it('plans by count and rejects conflicting or invalid counts', () => {
    expect(planLongLoop({ repeats: 2, loopSeconds: 1 })).toEqual({
      repeats: 2,
      loopSeconds: 1,
      durationSeconds: 2
    });
    expect(planLongLoop({ hours: 0.01, loopSeconds: 1 }).durationSeconds).toBeGreaterThanOrEqual(36);
    expect(() => planLongLoop({ hours: 1, repeats: 2, loopSeconds: 1 })).toThrow(/mutually exclusive/);
    expect(() => planLongLoop({ repeats: 0, loopSeconds: 1 })).toThrow(/from 1 to/);
    expect(() => planLongLoop({ repeats: MAX_LOOP_REPEATS + 1, loopSeconds: 1 })).toThrow(/from 1 to/);
  });
});

describe('triangle encode --youtube', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'triangle-encode-youtube-'));
  });

  it('fails clearly when ffmpeg is missing and leaves no partial file', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, testFrames(4));
    const dest = join(out, 'missing');
    const env = { PATH: pathWithoutFfmpeg(out) };

    const result = await triangle(['encode', sequence, '--youtube', '-o', dest], env);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(FFMPEG_ENCODE_MISSING_MESSAGE);
    expect(existsSync(join(dest, 'sequence-youtube.mp4'))).toBe(false);
    expect(existsSync(join(dest, 'sequence-youtube.mp4.partial'))).toBe(false);
  });

  it('rejects out-of-range long-loop flags in the CLI parser', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, testFrames(4));

    const zeroHours = await triangle(['encode', sequence, '--loop-hours', '0']);
    expect(zeroHours.code).toBe(1);
    expect(zeroHours.stderr).toMatch(/at most 12|above 0/);

    const tooManyRepeats = await triangle(['encode', sequence, '--loop-repeats', '100001']);
    expect(tooManyRepeats.code).toBe(1);
    expect(tooManyRepeats.stderr).toMatch(/100000/);

    const both = await triangle(['encode', sequence, '--loop-hours', '1', '--loop-repeats', '2']);
    expect(both.code).toBe(1);
    expect(both.stderr).toMatch(/mutually exclusive/);
  });

  it.runIf(encodeTestReady())(
    'writes a High-profile yuv420p BT.709 MP4 with a closed GOP that divides the loop',
    async () => {
      const frameCount = 24;
      const sequence = join(out, 'sequence');
      writeSequence(sequence, testFrames(frameCount), 24);
      const dest = join(out, 'youtube');

      const result = await triangle(['encode', sequence, '--youtube', '-o', dest]);
      expect(result.code, result.stderr).toBe(0);
      const summary = JSON.parse(result.stdout) as {
        youtube: string;
        fps: number;
        frameCount: number;
        format: string[];
        warnings?: string[];
      };
      expect(summary.format).toEqual(['mp4']);
      expect(summary.frameCount).toBe(frameCount);
      expect(existsSync(summary.youtube)).toBe(true);

      const streams = probeStreams(summary.youtube);
      const video = streams.find((stream) => stream.codec_type === 'video')!;
      expect(video.codec_name).toBe('h264');
      expect(video.profile).toBe('High');
      expect(video.pix_fmt).toBe('yuv420p');
      expect(video.width).toBe(64);
      expect(video.height).toBe(36);
      expect(video.color_space).toBe('bt709');
      expect(video.color_primaries).toBe('bt709');
      expect(video.color_transfer).toBe('bt709');

      const keyint = chooseKeyint(frameCount, 24);
      expect(keyint).toBe(12);
      expect(countKeyframes(summary.youtube)).toBe(frameCount / keyint);
    }
  );

  it.runIf(encodeTestReady())('holds 12 fps frames to 24 fps output', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, testFrames(12), 12);
    const dest = join(out, 'hold');

    const result = await triangle(['encode', sequence, '--youtube', '-o', dest]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as { youtube: string };
    const video = probeStreams(summary.youtube).find((stream) => stream.codec_type === 'video')!;
    expect(video.avg_frame_rate).toBe('24/1');
    expect(countFrames(summary.youtube)).toBe(24);
  });

  it.runIf(encodeTestReady())(
    'stream-copies a long loop without duplicating or freezing the seam frame',
    async () => {
      const sequence = join(out, 'sequence');
      writeSequence(sequence, testFrames(16), 24);
      const dest = join(out, 'long');

      const result = await triangle(['encode', sequence, '--youtube', '--loop-repeats', '2', '-o', dest]);
      expect(result.code, result.stderr).toBe(0);
      const summary = JSON.parse(result.stdout) as {
        youtube: string;
        longLoop: {
          path: string;
          repeats: number;
          loopSeconds: number;
          durationSeconds: number;
          estimatedBytes: number;
        };
      };
      expect(summary.longLoop.repeats).toBe(2);
      expect(summary.longLoop.loopSeconds).toBeCloseTo(16 / 24);
      expect(summary.longLoop.durationSeconds).toBeCloseTo(32 / 24);
      expect(summary.longLoop.estimatedBytes).toBeGreaterThan(0);
      expect(existsSync(summary.longLoop.path)).toBe(true);
      expect(summary.longLoop.path).toContain('sequence-youtube-2repeats.mp4');

      const base = frameHashes(summary.youtube);
      const repeated = frameHashes(summary.longLoop.path);
      expect(base).toHaveLength(16);
      expect(repeated).toEqual([...base, ...base]);
    }
  );

  it.runIf(encodeTestReady())('expands by --loop-hours and names the file with the hours value', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, testFrames(16), 24);
    const dest = join(out, 'hours');

    const result = await triangle(['encode', sequence, '--loop-hours', '0.01', '-o', dest]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as {
      youtube: string;
      longLoop: { path: string; repeats: number; durationSeconds: number };
    };
    expect(summary.longLoop.repeats).toBe(Math.ceil((0.01 * 3600) / (16 / 24)));
    expect(summary.longLoop.durationSeconds).toBeGreaterThanOrEqual(0.01 * 3600);
    expect(summary.longLoop.path.endsWith('sequence-youtube-0.01h.mp4')).toBe(true);
    expect(existsSync(summary.longLoop.path)).toBe(true);
  });

  it.runIf(encodeTestReady())('adds a silent AAC stereo 48 kHz track when asked', async () => {
    const sequence = join(out, 'sequence');
    writeSequence(sequence, testFrames(16), 24);
    const dest = join(out, 'audio');

    const result = await triangle([
      'encode',
      sequence,
      '--youtube',
      '--silent-audio',
      '--loop-repeats',
      '2',
      '-o',
      dest
    ]);
    expect(result.code, result.stderr).toBe(0);
    const summary = JSON.parse(result.stdout) as { youtube: string; longLoop: { path: string } };
    const audio = probeStreams(summary.youtube).find((stream) => stream.codec_type === 'audio')!;
    expect(audio.codec_name).toBe('aac');
    expect(audio.sample_rate).toBe('48000');
    expect(audio.channels).toBe(2);

    // The concat stream copy keeps the audio track in the long loop too.
    const longAudio = probeStreams(summary.longLoop.path).find((stream) => stream.codec_type === 'audio')!;
    expect(longAudio.codec_name).toBe('aac');
    expect(longAudio.sample_rate).toBe('48000');
    expect(longAudio.channels).toBe(2);
  });
});
