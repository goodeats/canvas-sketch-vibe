/// <reference path="../types/gifenc.d.ts" />
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import gifencDefault, * as gifencNs from 'gifenc';
import { PNG } from 'pngjs';
import {
  assertFfmpegOnPath,
  encodeYoutubeLongLoop,
  encodeYoutubeMp4,
  FFMPEG_ENCODE_MISSING_MESSAGE,
  fileBytes,
  LONG_LOOP_WARN_BYTES,
  planLongLoop,
  stageFrameSymlinks
} from './encode-youtube.js';
import { pingPongFrames } from './ping-pong.js';
import type { SequenceFrameRecord, SequenceManifest } from './run-sequence.js';

type GifencApi = {
  GIFEncoder: typeof gifencNs.GIFEncoder;
  quantize: typeof gifencNs.quantize;
  applyPalette: typeof gifencNs.applyPalette;
};

/**
 * `gifenc` interop differs by loader:
 * - Vitest / some tsx roots: named exports on the namespace
 * - CLI tsx from this package: default export is the `{ GIFEncoder, quantize, … }` bag
 */
function resolveGifenc(): GifencApi {
  if (
    typeof gifencNs.GIFEncoder === 'function' &&
    typeof gifencNs.quantize === 'function' &&
    typeof gifencNs.applyPalette === 'function'
  ) {
    return {
      GIFEncoder: gifencNs.GIFEncoder,
      quantize: gifencNs.quantize,
      applyPalette: gifencNs.applyPalette
    };
  }

  const candidates: unknown[] = [gifencDefault, gifencNs.default];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const bag = candidate as Partial<GifencApi>;
    if (
      typeof bag.GIFEncoder === 'function' &&
      typeof bag.quantize === 'function' &&
      typeof bag.applyPalette === 'function'
    ) {
      return bag as GifencApi;
    }
  }

  throw new Error('triangle encode: gifenc module did not expose GIFEncoder/quantize/applyPalette');
}

const { GIFEncoder, quantize, applyPalette } = resolveGifenc();

export { FFMPEG_ENCODE_MISSING_MESSAGE };

const QUANTIZE_FORMAT = 'rgb565' as const;
const MAX_GIF_COLORS = 256;

export interface EncodeSequenceInput {
  sequenceDir: string;
  /** Write GIF when true. At least one of gif/mp4/youtube must be true. */
  gif?: boolean;
  /** Write MP4 when true. Requires ffmpeg on PATH. */
  mp4?: boolean;
  /** Output directory (default: the sequence directory). */
  outDir?: string;
  /** Override manifest fps for encoder timing only. Never rewrites sequence.json. */
  fps?: number;
  /** Floyd–Steinberg dither when mapping pixels onto the GIF palette. Off by default. */
  dither?: boolean;
  /** Play frames forward then backward (endpoints not repeated) for a seamless loop. */
  pingPong?: boolean;
  /** Write a YouTube-ready `sequence-youtube.mp4`. Implied by the long-loop flags. */
  youtube?: boolean;
  /** Expand the base YouTube MP4 to at least this many hours by stream-copying. */
  loopHours?: number;
  /** Expand the base YouTube MP4 by this many repeats by stream-copying. */
  loopRepeats?: number;
  /** Add a silent AAC-LC stereo 48 kHz track to the YouTube MP4. */
  silentAudio?: boolean;
}

export interface EncodeLongLoopResult {
  path: string;
  repeats: number;
  loopSeconds: number;
  durationSeconds: number;
  estimatedBytes: number;
}

export interface EncodeSequenceResult {
  gif?: string;
  mp4?: string;
  youtube?: string;
  longLoop?: EncodeLongLoopResult;
  warnings?: string[];
  fps: number;
  frameCount: number;
  format: Array<'gif' | 'mp4'>;
}

export interface EncodeGifInput {
  framePaths: string[];
  fps: number;
  outPath: string;
  dither?: boolean;
}

export interface EncodeGifBytesInput {
  /** PNG frame bytes in order. */
  frames: Buffer[];
  /**
   * Uniform frames-per-second timing when `delaysMs` is omitted.
   * Ignored when `delaysMs` is provided (per-frame source timing).
   */
  fps?: number;
  /**
   * Per-frame delay in milliseconds (gifenc units). Length must match `frames`.
   * Prefer this when preserving a source GIF's timing; otherwise pass `fps`.
   */
  delaysMs?: number[];
  /** Netscape loop count. `0` (default) means forever. */
  loop?: number;
  dither?: boolean;
}

/**
 * Encode a `triangle sequence` output directory into GIF and/or MP4.
 * Reads `sequence.json` + listed PNG frames. Does not re-render or touch the database.
 */
export function encodeSequence(input: EncodeSequenceInput): EncodeSequenceResult {
  const wantGif = Boolean(input.gif);
  const wantMp4 = Boolean(input.mp4);
  const wantYoutube =
    Boolean(input.youtube) || input.loopHours !== undefined || input.loopRepeats !== undefined;
  if (input.loopHours !== undefined && input.loopRepeats !== undefined) {
    throw new Error('triangle encode: --loop-hours and --loop-repeats are mutually exclusive');
  }
  if (!wantGif && !wantMp4 && !wantYoutube) {
    throw new Error('triangle encode: pass --gif, --mp4, and/or --youtube');
  }

  const sequenceDir = resolve(input.sequenceDir);
  if (!existsSync(sequenceDir) || !statSync(sequenceDir).isDirectory()) {
    throw new Error(`triangle encode: ${sequenceDir} is not a sequence directory`);
  }

  const manifest = readManifest(join(sequenceDir, 'sequence.json'));
  const sourcePaths = resolveFramePaths(sequenceDir, manifest);
  // Ping-pong only reorders the paths handed to the encoder. sequence.json and
  // the PNG files are never rewritten.
  const framePaths = input.pingPong ? pingPongFrames(sourcePaths) : sourcePaths;
  const fps = resolveFps(input.fps, manifest.fps);
  const outDir = resolve(input.outDir ?? sequenceDir);
  mkdirSync(outDir, { recursive: true });

  const format: Array<'gif' | 'mp4'> = [];
  const result: EncodeSequenceResult = { fps, frameCount: framePaths.length, format };

  if (wantGif) {
    const gifPath = join(outDir, 'sequence.gif');
    encodeGif({
      framePaths,
      fps,
      outPath: gifPath,
      dither: Boolean(input.dither)
    });
    result.gif = gifPath;
    format.push('gif');
  }

  if (wantMp4) {
    const mp4Path = join(outDir, 'sequence.mp4');
    encodeMp4({ framePaths, fps, outPath: mp4Path });
    result.mp4 = mp4Path;
    format.push('mp4');
  }

  if (wantYoutube) {
    const youtubePath = join(outDir, 'sequence-youtube.mp4');
    const encoded = encodeYoutubeMp4({
      framePaths,
      fps,
      outPath: youtubePath,
      silentAudio: Boolean(input.silentAudio)
    });
    result.youtube = youtubePath;
    format.push('mp4');
    const warnings = [...encoded.warnings];

    const wantsLongLoop = input.loopHours !== undefined || input.loopRepeats !== undefined;
    if (wantsLongLoop) {
      const loopSeconds = encoded.outputFrameCount / encoded.outputFps;
      const plan = planLongLoop({
        ...(input.loopHours !== undefined ? { hours: input.loopHours } : {}),
        ...(input.loopRepeats !== undefined ? { repeats: input.loopRepeats } : {}),
        loopSeconds
      });
      const longLoopName =
        input.loopHours !== undefined
          ? `sequence-youtube-${input.loopHours}h.mp4`
          : `sequence-youtube-${plan.repeats}repeats.mp4`;
      const longLoopPath = join(outDir, longLoopName);
      encodeYoutubeLongLoop({
        basePath: youtubePath,
        outPath: longLoopPath,
        repeats: plan.repeats
      });
      const estimatedBytes = fileBytes(youtubePath) * plan.repeats;
      if (estimatedBytes > LONG_LOOP_WARN_BYTES) {
        warnings.push(
          `triangle encode: the long loop is about ${(estimatedBytes / 1024 ** 3).toFixed(1)} GB; uploading or storing a file over 50 GB may take a very long time.`
        );
      }
      result.longLoop = {
        path: longLoopPath,
        repeats: plan.repeats,
        loopSeconds: plan.loopSeconds,
        durationSeconds: plan.durationSeconds,
        estimatedBytes
      };
    }

    if (warnings.length > 0) result.warnings = warnings;
  }

  return result;
}

/** Encode PNG frame buffers to an animated GIF, one frame at a time (no full-RGBA batch). */
export function encodeGifBytes(input: EncodeGifBytesInput): Buffer {
  if (input.frames.length === 0) {
    throw new Error('triangle encode: sequence has no frames');
  }
  const delaysMs = resolveEncodeDelaysMs(input);
  const loop = input.loop ?? 0;
  if (!Number.isInteger(loop) || loop < 0) {
    throw new Error('triangle encode: loop must be an integer >= 0 (0 = forever)');
  }

  const gif = GIFEncoder();
  let width = 0;
  let height = 0;

  for (const [index, frameBytes] of input.frames.entries()) {
    const png = PNG.sync.read(frameBytes);
    if (index === 0) {
      width = png.width;
      height = png.height;
    } else if (png.width !== width || png.height !== height) {
      throw new Error(
        `triangle encode: frame ${index} is ${png.width}x${png.height}, expected ${width}x${height}`
      );
    }

    const rgba = new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.byteLength);
    const palette = quantize(rgba, MAX_GIF_COLORS, { format: QUANTIZE_FORMAT });
    const indexBitmap = input.dither
      ? applyPaletteDithered(rgba, palette, width, height)
      : applyPalette(rgba, palette, QUANTIZE_FORMAT);

    gif.writeFrame(indexBitmap, width, height, {
      palette,
      delay: delaysMs[index]!,
      // First frame carries the Netscape loop extension: 0 = forever.
      repeat: loop
    });
  }

  gif.finish();
  return Buffer.from(gif.bytes());
}

function resolveEncodeDelaysMs(input: EncodeGifBytesInput): number[] {
  if (input.delaysMs !== undefined) {
    if (input.delaysMs.length !== input.frames.length) {
      throw new Error(
        `triangle encode: delaysMs length ${input.delaysMs.length} does not match frame count ${input.frames.length}`
      );
    }
    for (const [index, delayMs] of input.delaysMs.entries()) {
      if (!Number.isFinite(delayMs) || delayMs < 0) {
        throw new Error(`triangle encode: delaysMs[${index}] must be a non-negative number`);
      }
    }
    return input.delaysMs;
  }
  if (input.fps === undefined || !Number.isFinite(input.fps) || input.fps <= 0) {
    throw new Error('triangle encode: pass fps or delaysMs');
  }
  const delayMs = Math.round(1000 / input.fps);
  return Array.from({ length: input.frames.length }, () => delayMs);
}

/** Encode PNG frames to an animated GIF, one frame at a time (no full-RGBA batch). */
export function encodeGif(input: EncodeGifInput): void {
  const outPath = resolve(input.outPath);
  mkdirSync(dirname(outPath), { recursive: true });
  const tempPath = `${outPath}.partial`;
  rmSync(tempPath, { force: true });
  rmSync(outPath, { force: true });

  try {
    const bytes = encodeGifBytes({
      frames: input.framePaths.map((framePath) => readFileSync(framePath)),
      fps: input.fps,
      loop: 0,
      dither: input.dither
    });
    writeFileSync(tempPath, bytes);
    renameSync(tempPath, outPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    rmSync(outPath, { force: true });
    throw error;
  }
}

function encodeMp4(input: { framePaths: string[]; fps: number; outPath: string }): void {
  assertFfmpegOnPath();
  if (input.framePaths.length === 0) {
    throw new Error('triangle encode: sequence has no frames');
  }
  if (!Number.isFinite(input.fps) || input.fps <= 0) {
    throw new Error('triangle encode: --fps must be a positive number');
  }

  const outPath = resolve(input.outPath);
  mkdirSync(dirname(outPath), { recursive: true });
  const tempPath = `${outPath}.partial`;
  rmSync(tempPath, { force: true });
  rmSync(outPath, { force: true });

  // Stage contiguous frame-%04d.png links so ffmpeg can use the same pattern as the ticket.
  const staging = stageFrameSymlinks(input.framePaths);
  try {
    const result = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-framerate',
        String(input.fps),
        '-i',
        join(staging, 'frame-%04d.png'),
        '-vf',
        'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        // tempPath ends in `.partial`; force the muxer so ffmpeg does not guess from the suffix.
        '-f',
        'mp4',
        tempPath
      ],
      { encoding: 'utf8' }
    );
    if (result.error) {
      if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(FFMPEG_ENCODE_MISSING_MESSAGE);
      }
      throw new Error(`triangle encode: ffmpeg failed (${result.error.message})`);
    }
    if (result.status !== 0) {
      const detail = result.stderr.trim() || `exit ${result.status}`;
      throw new Error(`triangle encode: ffmpeg could not write MP4 (${detail})`);
    }
    renameSync(tempPath, outPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    rmSync(outPath, { force: true });
    throw error;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function readManifest(path: string): SequenceManifest {
  if (!existsSync(path)) {
    throw new Error(`triangle encode: missing sequence.json in ${dirname(path)}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`triangle encode: could not parse sequence.json (${(error as Error).message})`);
  }
  if (!raw || typeof raw !== 'object') {
    throw new Error('triangle encode: sequence.json must be an object');
  }
  const manifest = raw as Partial<SequenceManifest>;
  if (!Number.isFinite(manifest.fps) || (manifest.fps as number) <= 0) {
    throw new Error('triangle encode: sequence.json must include a positive fps');
  }
  if (!Number.isInteger(manifest.frameCount) || (manifest.frameCount as number) < 0) {
    throw new Error('triangle encode: sequence.json must include frameCount');
  }
  if (!Array.isArray(manifest.frames)) {
    throw new Error('triangle encode: sequence.json must include frames');
  }
  if (manifest.frames.length === 0 || manifest.frameCount === 0) {
    throw new Error('triangle encode: sequence has no frames');
  }
  if (manifest.frames.length !== manifest.frameCount) {
    throw new Error(
      `triangle encode: frameCount ${manifest.frameCount} does not match frames.length ${manifest.frames.length}`
    );
  }
  return manifest as SequenceManifest;
}

function resolveFramePaths(sequenceDir: string, manifest: SequenceManifest): string[] {
  const paths: string[] = [];
  for (const [index, frame] of manifest.frames.entries()) {
    const record = frame as SequenceFrameRecord | undefined;
    if (!record || typeof record.file !== 'string' || record.file.length === 0) {
      throw new Error(`triangle encode: frames[${index}] is missing file`);
    }
    const framePath = join(sequenceDir, record.file);
    if (!existsSync(framePath)) {
      throw new Error(`triangle encode: missing frame ${record.file}`);
    }
    paths.push(framePath);
  }
  return paths;
}

function resolveFps(override: number | undefined, manifestFps: number): number {
  if (override === undefined) return manifestFps;
  if (!Number.isFinite(override) || override <= 0) {
    throw new Error('triangle encode: --fps must be a positive number');
  }
  return override;
}

/**
 * Map RGBA onto a palette with Floyd–Steinberg dithering.
 * Deterministic for the same pixels + palette; used only when `--dither` is set.
 */
function applyPaletteDithered(
  rgba: Uint8Array,
  palette: number[][],
  width: number,
  height: number
): Uint8Array {
  const work = Float64Array.from(rgba);
  const index = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      const offset = pixel * 4;
      const r = clampByte(work[offset]!);
      const g = clampByte(work[offset + 1]!);
      const b = clampByte(work[offset + 2]!);
      const nearest = nearestPaletteIndex(palette, r, g, b);
      index[pixel] = nearest;
      const [pr, pg, pb] = palette[nearest]!;
      const errR = r - (pr ?? 0);
      const errG = g - (pg ?? 0);
      const errB = b - (pb ?? 0);
      distributeError(work, width, height, x + 1, y, errR, errG, errB, 7 / 16);
      distributeError(work, width, height, x - 1, y + 1, errR, errG, errB, 3 / 16);
      distributeError(work, width, height, x, y + 1, errR, errG, errB, 5 / 16);
      distributeError(work, width, height, x + 1, y + 1, errR, errG, errB, 1 / 16);
    }
  }
  return index;
}

function nearestPaletteIndex(palette: number[][], r: number, g: number, b: number): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < palette.length; i += 1) {
    const color = palette[i]!;
    const dr = r - (color[0] ?? 0);
    const dg = g - (color[1] ?? 0);
    const db = b - (color[2] ?? 0);
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function distributeError(
  work: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  errR: number,
  errG: number,
  errB: number,
  weight: number
): void {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const offset = (y * width + x) * 4;
  work[offset]! += errR * weight;
  work[offset + 1]! += errG * weight;
  work[offset + 2]! += errB * weight;
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value;
}
