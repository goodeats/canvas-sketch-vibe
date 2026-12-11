import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const FFMPEG_ENCODE_MISSING_MESSAGE =
  'triangle encode: ffmpeg is not on PATH. GIF encoding works without ffmpeg. Install ffmpeg to write MP4.';

export const LIBX264_MISSING_MESSAGE =
  'triangle encode: this ffmpeg build is missing the libx264 encoder. Install an ffmpeg build with libx264 to write the YouTube MP4.';

/** Warn when a copied long loop is larger than this (about 50 GB). */
export const LONG_LOOP_WARN_BYTES = 50 * 1024 ** 3;
/** Heads-up threshold for width x height x frames (about 240 frames at 4K). */
export const RENDER_BUDGET_PIXELS = 2_000_000_000;
export const MAX_LOOP_HOURS = 12;
export const MAX_LOOP_REPEATS = 100_000;

const YOUTUBE_MIN_FPS = 24;
const YOUTUBE_HOLD_FPS = 24;
const YOUTUBE_MAX_COMFORTABLE_FPS = 30;

export interface YoutubeFpsPlan {
  inputFps: number;
  outputFps: number;
  outputFrameCount: number;
  /** Set when frames below 24 fps are held to 24 fps. */
  holdFps?: number;
  keyint: number;
  warnings: string[];
}

export interface YoutubeMp4ArgsInput {
  /** ffmpeg input pattern, for example /tmp/frames/frame-%04d.png. */
  inputPattern: string;
  outputPath: string;
  frameCount: number;
  fps: number;
  silentAudio?: boolean;
}

export interface ConcatArgsInput {
  listPath: string;
  outputPath: string;
}

export interface EncodeYoutubeMp4Input {
  framePaths: string[];
  fps: number;
  outPath: string;
  silentAudio?: boolean;
}

export interface EncodeYoutubeMp4Result {
  path: string;
  outputFps: number;
  outputFrameCount: number;
  keyint: number;
  warnings: string[];
}

export interface EncodeYoutubeLongLoopInput {
  basePath: string;
  outPath: string;
  repeats: number;
}

export interface EncodeYoutubeLongLoopResult {
  path: string;
  repeats: number;
}

export interface LongLoopPlan {
  repeats: number;
  loopSeconds: number;
  durationSeconds: number;
}

/**
 * Largest divisor of `frameCount` that is no more than `round(fps / 2)`.
 * A closed GOP whose keyframe interval divides the loop length keeps the seam clean.
 */
export function chooseKeyint(frameCount: number, fps: number): number {
  if (!Number.isInteger(frameCount) || frameCount < 1) {
    throw new Error('triangle encode: frame count must be a positive integer');
  }
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error('triangle encode: --fps must be a positive number');
  }
  const cap = Math.max(1, Math.round(fps / 2));
  for (let keyint = cap; keyint >= 1; keyint -= 1) {
    if (frameCount % keyint === 0) return keyint;
  }
  return 1;
}

/**
 * Resolve the output frame rate and keyframe interval for a YouTube MP4.
 * 24 fps and above pass through (above 30 warns). Lower rates hold frames to 24 fps when 24 divides evenly
 * (12, 8, 6, …); other low rates are rejected because holding would not be exact.
 */
export function planYoutubeFps(fps: number, frameCount: number): YoutubeFpsPlan {
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error('triangle encode: --fps must be a positive number');
  }
  if (!Number.isInteger(frameCount) || frameCount < 1) {
    throw new Error('triangle encode: frame count must be a positive integer');
  }

  const warnings: string[] = [];
  let outputFps = fps;
  let outputFrameCount = frameCount;
  let holdFps: number | undefined;

  if (fps < YOUTUBE_MIN_FPS) {
    const ratio = YOUTUBE_HOLD_FPS / fps;
    if (!Number.isInteger(ratio)) {
      throw new Error(
        `triangle encode: ${fps} fps is below 24 and does not divide into 24 evenly; pass --fps 24 or re-author the loop at 24 fps.`
      );
    }
    outputFps = YOUTUBE_HOLD_FPS;
    outputFrameCount = frameCount * ratio;
    holdFps = YOUTUBE_HOLD_FPS;
  } else if (fps > YOUTUBE_MAX_COMFORTABLE_FPS) {
    warnings.push(`triangle encode: ${fps} fps is above 30; YouTube's 4K level 5.1 limit is 30 fps.`);
  }

  const keyint = chooseKeyint(outputFrameCount, outputFps);
  if (keyint < 4) {
    warnings.push(
      `triangle encode: only ${keyint} frame${keyint === 1 ? '' : 's'} between keyframes; keyframes are dense and bitrate will rise.`
    );
  }

  return { inputFps: fps, outputFps, outputFrameCount, holdFps, keyint, warnings };
}

/** Build the ffmpeg argument list for the base YouTube MP4 (no spawn). */
export function buildYoutubeMp4Args(input: YoutubeMp4ArgsInput): string[] {
  const plan = planYoutubeFps(input.fps, input.frameCount);
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    String(input.fps),
    '-i',
    input.inputPattern
  ];

  if (input.silentAudio) {
    args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
  }

  args.push(
    '-vf',
    buildFilterChain(plan),
    '-c:v',
    'libx264',
    '-profile:v',
    'high',
    '-level',
    '5.1',
    '-pix_fmt',
    'yuv420p',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-bf',
    '2',
    '-crf',
    '18',
    '-maxrate',
    '45M',
    '-bufsize',
    '90M',
    '-g',
    String(plan.keyint),
    '-keyint_min',
    String(plan.keyint),
    '-sc_threshold',
    '0',
    '-x264-params',
    'open-gop=0:scenecut=0:colorprim=bt709:transfer=bt709:colormatrix=bt709',
    '-movflags',
    '+faststart'
  );

  if (input.silentAudio) {
    args.push('-c:a', 'aac', '-shortest');
  }

  // outputPath ends in `.partial`; force the muxer so ffmpeg does not guess from the suffix.
  args.push('-f', 'mp4', input.outputPath);
  return args;
}

/** Build the ffmpeg argument list for a stream-copy long loop (no spawn). */
export function buildConcatArgs(input: ConcatArgsInput): string[] {
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    input.listPath,
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    input.outputPath
  ];
}

/** Repeats needed to reach `hours` at `loopSeconds` per loop, rounded up. */
export function planLoopRepeats(hours: number, loopSeconds: number): number {
  assertLoopSeconds(loopSeconds);
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_LOOP_HOURS) {
    throw new Error(`triangle encode: --loop-hours must be above 0 and at most ${MAX_LOOP_HOURS}`);
  }
  return Math.ceil((hours * 3600) / loopSeconds);
}

/** Validate a long-loop request and compute its repeats and duration. */
export function planLongLoop(input: { hours?: number; repeats?: number; loopSeconds: number }): LongLoopPlan {
  const loopSeconds = assertLoopSeconds(input.loopSeconds);
  if (input.hours !== undefined && input.repeats !== undefined) {
    throw new Error('triangle encode: --loop-hours and --loop-repeats are mutually exclusive');
  }

  let repeats: number;
  if (input.hours !== undefined) {
    repeats = planLoopRepeats(input.hours, loopSeconds);
  } else if (input.repeats !== undefined) {
    if (!Number.isInteger(input.repeats) || input.repeats < 1 || input.repeats > MAX_LOOP_REPEATS) {
      throw new Error(`triangle encode: --loop-repeats must be an integer from 1 to ${MAX_LOOP_REPEATS}`);
    }
    repeats = input.repeats;
  } else {
    throw new Error('triangle encode: --loop-hours or --loop-repeats is required for a long loop');
  }

  return { repeats, loopSeconds, durationSeconds: repeats * loopSeconds };
}

/** Warnings for a sequence large enough to be slow to encode; never an error. */
export function renderBudgetWarnings(width: number, height: number, frameCount: number): string[] {
  const pixels = width * height * frameCount;
  if (pixels <= RENDER_BUDGET_PIXELS) return [];
  const billions = (pixels / 1_000_000_000).toFixed(2);
  return [
    `triangle encode: ${width}x${height} at ${frameCount} frames is ${billions} billion pixels; rendering and encoding this sequence will take a long time and a lot of memory.`
  ];
}

/** Reuse the existing ffmpeg check; the YouTube path also needs libx264. */
export function assertFfmpegOnPath(): void {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (probe.error && (probe.error as NodeJS.ErrnoException).code === 'ENOENT') {
    throw new Error(FFMPEG_ENCODE_MISSING_MESSAGE);
  }
}

export function assertFfmpegCanEncodeH264(): void {
  assertFfmpegOnPath();
  const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  if (encoders.error) {
    if ((encoders.error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(FFMPEG_ENCODE_MISSING_MESSAGE);
    }
    throw new Error(`triangle encode: ffmpeg failed (${encoders.error.message})`);
  }
  if (encoders.status !== 0) {
    throw new Error('triangle encode: could not list ffmpeg encoders');
  }
  const available = `${encoders.stdout ?? ''}\n${encoders.stderr ?? ''}`;
  if (!/\blibx264\b/.test(available)) {
    throw new Error(LIBX264_MISSING_MESSAGE);
  }
}

/** Stage contiguous frame-NNNN.png links so ffmpeg can use one input pattern. */
export function stageFrameSymlinks(framePaths: string[]): string {
  const staging = mkdtempSync(join(tmpdir(), 'triangle-encode-'));
  try {
    for (const [index, framePath] of framePaths.entries()) {
      symlinkSync(resolve(framePath), join(staging, `frame-${String(index).padStart(4, '0')}.png`));
    }
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  return staging;
}

/** Encode the base YouTube-ready MP4. Writes `outPath.partial`, then renames. */
export function encodeYoutubeMp4(input: EncodeYoutubeMp4Input): EncodeYoutubeMp4Result {
  if (input.framePaths.length === 0) {
    throw new Error('triangle encode: sequence has no frames');
  }
  if (!Number.isFinite(input.fps) || input.fps <= 0) {
    throw new Error('triangle encode: --fps must be a positive number');
  }

  // Resolve timing and keyint before the capability probe, so bad fps values fail clearly.
  const plan = planYoutubeFps(input.fps, input.framePaths.length);
  assertFfmpegCanEncodeH264();

  const warnings = [...plan.warnings, ...frameSizeWarnings(input.framePaths[0]!, input.framePaths.length)];

  const outPath = resolve(input.outPath);
  mkdirSync(dirname(outPath), { recursive: true });
  const tempPath = `${outPath}.partial`;
  rmSync(tempPath, { force: true });
  rmSync(outPath, { force: true });

  const staging = stageFrameSymlinks(input.framePaths);
  try {
    runFfmpeg(
      buildYoutubeMp4Args({
        inputPattern: join(staging, 'frame-%04d.png'),
        outputPath: tempPath,
        frameCount: input.framePaths.length,
        fps: input.fps,
        silentAudio: Boolean(input.silentAudio)
      }),
      'write YouTube MP4'
    );
    renameSync(tempPath, outPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    rmSync(outPath, { force: true });
    throw error;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }

  return {
    path: outPath,
    outputFps: plan.outputFps,
    outputFrameCount: plan.outputFrameCount,
    keyint: plan.keyint,
    warnings
  };
}

/**
 * Stream-copy the base MP4 into a long loop with the concat demuxer.
 * No re-encode, so the base file's GOP and audio stream are preserved.
 */
export function encodeYoutubeLongLoop(input: EncodeYoutubeLongLoopInput): EncodeYoutubeLongLoopResult {
  assertFfmpegOnPath();
  if (!Number.isInteger(input.repeats) || input.repeats < 1 || input.repeats > MAX_LOOP_REPEATS) {
    throw new Error(`triangle encode: --loop-repeats must be an integer from 1 to ${MAX_LOOP_REPEATS}`);
  }
  const basePath = resolve(input.basePath);
  if (!existsSync(basePath)) {
    throw new Error(`triangle encode: missing base YouTube MP4 ${basePath}`);
  }

  const outPath = resolve(input.outPath);
  mkdirSync(dirname(outPath), { recursive: true });
  const tempPath = `${outPath}.partial`;
  rmSync(tempPath, { force: true });
  rmSync(outPath, { force: true });

  const workDir = mkdtempSync(join(tmpdir(), 'triangle-concat-'));
  const listPath = join(workDir, 'concat.txt');
  const quoted = quoteConcatPath(basePath);
  writeFileSync(listPath, `${Array.from({ length: input.repeats }, () => `file '${quoted}'`).join('\n')}\n`);

  try {
    runFfmpeg(buildConcatArgs({ listPath, outputPath: tempPath }), 'join the long loop');
    renameSync(tempPath, outPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    rmSync(outPath, { force: true });
    throw error;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  return { path: outPath, repeats: input.repeats };
}

/** Size of an existing file; used for the long-loop size estimate. */
export function fileBytes(path: string): number {
  return statSync(path).size;
}

function buildFilterChain(plan: YoutubeFpsPlan): string {
  const filters: string[] = [];
  if (plan.holdFps !== undefined) filters.push(`fps=${plan.holdFps}`);
  // Convert RGB to YUV with the BT.709 matrix, then pad odd sizes to even.
  filters.push('scale=out_color_matrix=bt709');
  filters.push('pad=ceil(iw/2)*2:ceil(ih/2)*2');
  return filters.join(',');
}

function frameSizeWarnings(firstFramePath: string, frameCount: number): string[] {
  const size = readPngSize(firstFramePath);
  if (!size) return [];
  return renderBudgetWarnings(size.width, size.height, frameCount);
}

function readPngSize(path: string): { width: number; height: number } | undefined {
  let fd: number | undefined;
  try {
    fd = openSync(path, 'r');
    const header = Buffer.alloc(24);
    const read = readSync(fd, header, 0, header.length, 0);
    if (read < 24 || header.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return undefined;
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function assertLoopSeconds(loopSeconds: number): number {
  if (!Number.isFinite(loopSeconds) || loopSeconds <= 0) {
    throw new Error('triangle encode: the loop must be longer than zero seconds');
  }
  return loopSeconds;
}

function quoteConcatPath(path: string): string {
  return path.replace(/'/g, "'\\''");
}

function runFfmpeg(args: string[], action: string): void {
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (result.error) {
    if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(FFMPEG_ENCODE_MISSING_MESSAGE);
    }
    throw new Error(`triangle encode: ffmpeg failed (${result.error.message})`);
  }
  if (result.status !== 0) {
    const detail = result.stderr?.trim() || `exit ${result.status}`;
    throw new Error(`triangle encode: ffmpeg could not ${action} (${detail})`);
  }
}
