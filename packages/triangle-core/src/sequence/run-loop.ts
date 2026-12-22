import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertReleasedEngine } from '../engines.js';
import { generate } from '../generate.js';
import { parseRecipe, type Recipe, RecipeError } from '../recipe/parse-recipe.js';
import { renderPng } from '../render/render-png.js';
import { renderSvg } from '../render/render-svg.js';

/** Frame cap for `triangle loop` only. The rotoscope `sequence` cap stays at 240. */
export const LOOP_FRAME_CAP = 3600;
export const DEFAULT_LOOP_FRAMES = 120;
export const DEFAULT_LOOP_FPS = 24;
/** Warn above this many frames; time and memory grow with the loop length. */
export const LOOP_WARN_FRAMES = 240;
/** Warn above this many output pixels (3840x2160, about 8.3 MP). */
export const LOOP_WARN_PIXELS = 3840 * 2160;

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);

type LoopPathSegment = string | number;
type JsonObject = Record<string, unknown>;

export interface LoopFrameRecord {
  index: number;
  seed: string;
  engineVersion: string;
  fps: number;
  file: string;
  value: number;
}

export interface LoopManifest {
  seed: string;
  engineVersion: string;
  fps: number;
  layer: number;
  input: 'loop';
  frameCount: number;
  sourceFrameCount: number;
  truncated: boolean;
  frames: LoopFrameRecord[];
  loop: {
    param: string;
    from: number;
    to: number;
    closed: boolean;
    frames: number;
  };
}

export interface RunLoopInput {
  recipe: Recipe;
  seed: string;
  /** Exact retained engine. Never omitted, so generate cannot fall back to the latest engine. */
  engineVersion: string;
  /** Dot-separated recipe path that must already hold a number. */
  param: string;
  from: number;
  to: number;
  frames: number;
  fps: number;
  /** True (default) excludes `to`, so a periodic value closes back on frame 0. */
  loop: boolean;
  outDir: string;
  /** Render each PNG at this pixel width (aspect preserved). Omit for the recipe canvas. */
  width?: number;
}

export interface RunLoopResult {
  manifest: LoopManifest;
  manifestPath: string;
  framePaths: string[];
  warnings: string[];
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function showValue(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

function splitLoopPath(path: string): LoopPathSegment[] {
  const trimmed = path.trim();
  if (trimmed.length === 0) {
    throw new Error(
      'loop: --param needs a dot-separated recipe path, for example layers.0.designs.fields.0.phase'
    );
  }
  return trimmed.split('.').map((segment) => {
    if (segment.length === 0) {
      throw new Error(`loop: --param "${path}" has an empty segment`);
    }
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
      throw new Error(
        `loop: --param "${path}" has an unsupported segment "${segment}"; use dot-separated keys and array indexes`
      );
    }
    if (FORBIDDEN_SEGMENTS.has(segment)) {
      throw new Error(`loop: --param "${path}" is not a safe recipe path`);
    }
    return /^\d+$/.test(segment) ? Number(segment) : segment;
  });
}

function stepInto(cursor: unknown, segment: LoopPathSegment, path: string): unknown {
  if (Array.isArray(cursor)) {
    if (typeof segment !== 'number' || segment >= cursor.length) {
      throw new Error(`loop: --param "${path}" does not exist (array index ${String(segment)})`);
    }
    return cursor[segment];
  }
  if (isObject(cursor)) {
    const key = String(segment);
    if (!Object.hasOwn(cursor, key)) {
      throw new Error(`loop: --param "${path}" does not exist (missing "${key}")`);
    }
    return cursor[key];
  }
  throw new Error(`loop: --param "${path}" cannot be read past "${String(segment)}"`);
}

function resolveTarget(recipe: JsonObject, segments: LoopPathSegment[], path: string): unknown {
  let cursor: unknown = recipe;
  for (const segment of segments) cursor = stepInto(cursor, segment, path);
  return cursor;
}

function setTarget(recipe: JsonObject, segments: LoopPathSegment[], path: string, value: number): void {
  let cursor: unknown = recipe;
  for (const segment of segments.slice(0, -1)) cursor = stepInto(cursor, segment, path);
  const last = segments.at(-1);
  if (last === undefined) throw new Error(`loop: --param "${path}" is empty`);

  if (Array.isArray(cursor)) {
    if (typeof last !== 'number' || last >= cursor.length) {
      throw new Error(`loop: --param "${path}" does not exist (array index ${String(last)})`);
    }
    cursor[last] = value;
    return;
  }
  if (!isObject(cursor)) {
    throw new Error(`loop: --param "${path}" cannot be written at "${String(last)}"`);
  }
  cursor[String(last)] = value;
}

function assertLoopFps(fps: number): void {
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error('loop: --fps must be a positive number');
  }
}

function assertLoopFrames(frames: number): void {
  if (!Number.isInteger(frames) || frames < 1 || frames > LOOP_FRAME_CAP) {
    throw new Error(`loop: --frames must be an integer from 1 to ${LOOP_FRAME_CAP}`);
  }
}

function assertLoopSpan(from: number, to: number): void {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new Error('loop: --from and --to must be finite numbers');
  }
}

function assertLoopRecipe(recipe: Recipe): void {
  for (const [index, layer] of recipe.layers.entries()) {
    if (layer.designs.placement?.action === 'retry') {
      throw new Error(
        `triangle loop: placement action "retry" on layer ${index} is not stable across frames. Use action "skip", or remove placement. Retried positions change with the image in engine 2.1.0.`
      );
    }
  }
}

function loopRecipeAt(
  recipe: Recipe,
  segments: LoopPathSegment[],
  param: string,
  value: number,
  label: string
): Recipe {
  const next = structuredClone(recipe) as unknown as JsonObject;
  setTarget(next, segments, param, value);
  try {
    return parseRecipe(next);
  } catch (error) {
    if (error instanceof RecipeError) {
      throw new Error(`loop: ${label} ${showValue(value)} is invalid for "${param}": ${error.message}`);
    }
    throw error;
  }
}

/**
 * Evenly spaced values for one numeric recipe path.
 * Loop mode (default) excludes `to`, so index `frames` wraps back to `from`;
 * `--no-loop` includes `to` and divides by `frames - 1`.
 */
export function loopValues(from: number, to: number, frames: number, loop: boolean): number[] {
  assertLoopFrames(frames);
  assertLoopSpan(from, to);
  if (frames === 1) return [from];
  const span = to - from;
  const divisor = loop ? frames : frames - 1;
  return Array.from({ length: frames }, (_, index) => from + (span * index) / divisor);
}

/** Warnings for a loop that will take noticeably more time or memory. Never errors. */
export function loopWarnings(input: { frames: number; width: number; height: number }): string[] {
  const warnings: string[] = [];
  if (input.frames > LOOP_WARN_FRAMES) {
    warnings.push(
      `loop: ${input.frames} frames is over ${LOOP_WARN_FRAMES}; rendering and encoding will take more time and memory.`
    );
  }
  const pixels = input.width * input.height;
  if (pixels > LOOP_WARN_PIXELS) {
    const megapixels = (pixels / 1_000_000).toFixed(1);
    warnings.push(
      `loop: ${input.width}x${input.height} (${megapixels} MP) is over 3840x2160 (${(LOOP_WARN_PIXELS / 1_000_000).toFixed(1)} MP); rendering will take more time and memory.`
    );
  }
  return warnings;
}

/**
 * Walk one numeric recipe path across evenly spaced values at one seed and one exact
 * engine pin. Writes `frame-NNNN.png` plus a `sequence.json` that `triangle encode`
 * already reads. Only small frame records stay in memory.
 */
export function runLoop(input: RunLoopInput): RunLoopResult {
  assertReleasedEngine(input.engineVersion);
  assertLoopFps(input.fps);
  assertLoopFrames(input.frames);
  assertLoopSpan(input.from, input.to);
  assertLoopRecipe(input.recipe);
  if (input.width !== undefined && (!Number.isInteger(input.width) || input.width < 1)) {
    throw new Error('loop: --width must be a positive integer');
  }

  const segments = splitLoopPath(input.param);
  const base = input.recipe as unknown as JsonObject;
  const current = resolveTarget(base, segments, input.param);
  if (typeof current !== 'number') {
    throw new Error(
      `loop: --param "${input.param}" must point at a number; this recipe value is ${showValue(current)}`
    );
  }

  const values = loopValues(input.from, input.to, input.frames, input.loop);
  const firstValue = values[0]!;
  const lastValue = values.at(-1)!;
  // Fail fast on any value the schema rejects (for example a wave phase over 1)
  // before creating the output directory or rendering a single frame.
  loopRecipeAt(input.recipe, segments, input.param, firstValue, 'value');
  if (lastValue !== firstValue) {
    loopRecipeAt(input.recipe, segments, input.param, lastValue, 'value');
  }

  const outputWidth = input.width ?? input.recipe.canvas.width;
  const outputHeight =
    input.width === undefined
      ? input.recipe.canvas.height
      : Math.round((input.recipe.canvas.height * input.width) / input.recipe.canvas.width);
  const warnings = loopWarnings({ frames: values.length, width: outputWidth, height: outputHeight });

  mkdirSync(input.outDir, { recursive: true });

  const frames: LoopFrameRecord[] = [];
  const framePaths: string[] = [];
  for (const [index, value] of values.entries()) {
    const recipe = loopRecipeAt(input.recipe, segments, input.param, value, 'value');
    const scene = generate(recipe, input.seed, input.engineVersion);
    if (scene.engineVersion !== input.engineVersion) {
      throw new Error(
        `triangle loop: frame ${index} rendered with engine ${scene.engineVersion}, not the pinned ${input.engineVersion}`
      );
    }
    const file = `frame-${String(index).padStart(4, '0')}.png`;
    const png = renderPng(renderSvg(scene), input.width === undefined ? {} : { width: input.width });
    const framePath = join(input.outDir, file);
    writeFileSync(framePath, png);
    framePaths.push(framePath);
    frames.push({
      index,
      seed: input.seed,
      engineVersion: scene.engineVersion,
      fps: input.fps,
      file,
      value
    });
  }

  const manifest: LoopManifest = {
    seed: input.seed,
    engineVersion: input.engineVersion,
    fps: input.fps,
    layer: 0,
    input: 'loop',
    frameCount: frames.length,
    sourceFrameCount: frames.length,
    truncated: false,
    frames,
    loop: {
      param: input.param,
      from: input.from,
      to: input.to,
      closed: input.loop,
      frames: values.length
    }
  };

  const manifestPath = join(input.outDir, 'sequence.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  return { manifest, manifestPath, framePaths, warnings };
}
