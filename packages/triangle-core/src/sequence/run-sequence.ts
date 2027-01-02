import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { assertReleasedEngine } from '../engines.js';
import { generate } from '../generate.js';
import { parseRecipe, type Recipe, RecipeError } from '../recipe/parse-recipe.js';
import { renderPng } from '../render/render-png.js';
import { renderSvg } from '../render/render-svg.js';
import type { LockTrait, Scene } from '../scene.js';
import { fitPngBytes, pngBytesToDataUri } from './fit-png.js';
import { listFrames } from './frame-source.js';
import { frameSeed, type SeedMode } from './seed-mode.js';

export const SEQUENCE_FRAME_CAP = 240;
export const DEFAULT_SEQUENCE_FPS = 12;
/** Hosted MCP `sequence` tool hard cap (CLI stays at SEQUENCE_FRAME_CAP). */
export const HOSTED_SEQUENCE_FRAME_CAP = 48;
/** Max decoded bytes per source frame for the hosted MCP `sequence` tool. */
export const HOSTED_SEQUENCE_FRAME_MAX_BYTES = 2 * 1024 * 1024;
/** Max sum of decoded source-frame bytes for one hosted MCP `sequence` call. */
export const HOSTED_SEQUENCE_TOTAL_MAX_BYTES = 32 * 1024 * 1024;
/** Max rendered output bytes (PNG frames, or one GIF) returned by one hosted MCP `sequence` call. */
export const HOSTED_SEQUENCE_OUTPUT_MAX_BYTES = 8 * 1024 * 1024;

/** Reject a hosted sequence response that would exceed the documented output budget. */
export function assertSequenceOutputBudget(
  bytes: number,
  maxBytes: number = HOSTED_SEQUENCE_OUTPUT_MAX_BYTES
): void {
  if (bytes > maxBytes) {
    throw new Error(
      `triangle sequence: rendered output is ${bytes} bytes, over the ${maxBytes}-byte hosted budget. Send fewer frames, use a smaller canvas, or use encode "gif", which usually shrinks a sequence.`
    );
  }
}

export interface SequenceFrameRecord {
  index: number;
  seed: string;
  engineVersion: string;
  fps: number;
  /** Lowercase sha256 hex of the source frame file bytes, before downscaling. */
  sourceFrameHash: string;
  file: string;
}

export interface SequenceManifest {
  seed: string;
  /** Present only when `boil`; omitted for the default `stable` output. */
  seedMode?: SeedMode;
  engineVersion: string;
  fps: number;
  layer: number;
  input: 'png-directory' | 'video' | 'inline';
  frameCount: number;
  sourceFrameCount: number;
  truncated: boolean;
  sourceFrameHashAlgorithm: 'sha256';
  frames: SequenceFrameRecord[];
}

export interface RunSequenceResult {
  manifest: SequenceManifest;
  manifestPath: string;
  framePaths: string[];
  /** Rendered PNG bytes in frame order (same as framePaths). */
  framePngs: Buffer[];
  scenes: Scene[];
}

export interface RunSequenceInput {
  framesPath: string;
  recipe: Recipe;
  seed: string;
  /** Exact retained engine. Never omitted, so generate cannot fall back to the latest engine. */
  engineVersion: string;
  layer: number;
  fps: number;
  maxFrames: number;
  outDir: string;
  /** Frame 0 rolls normally; later frames lock traits from first or previous scene (engine 2.2.0). */
  chainBase?: 'first' | 'previous';
  lock?: LockTrait[];
  /** One seed for every frame (`stable`, default) or a deterministic seed per frame (`boil`). */
  seedMode?: SeedMode;
}

export interface SequenceSourceFrame {
  /** PNG bytes passed to fitPngBytes (JPEG inputs must be converted first). */
  bytes: Buffer;
  label?: string;
  /**
   * When set, used as `sourceFrameHash` instead of hashing `bytes`.
   * Use this when `bytes` were normalized (e.g. JPEG→PNG) so the hash still
   * covers the original source payload before downscale.
   */
  sourceFrameHash?: string;
}

export interface RunSequenceFromFramesInput {
  frames: SequenceSourceFrame[];
  recipe: Recipe;
  seed: string;
  engineVersion: string;
  layer: number;
  /**
   * When set, inject the current frame into every listed layer. Omitted keeps
   * the single `layer` behavior used by CLI `sequence`.
   */
  layers?: number[];
  fps: number;
  input: SequenceManifest['input'];
  sourceFrameCount: number;
  truncated: boolean;
  /** When set, writes `frame-NNNN.png` + `sequence.json` under this directory. */
  outDir?: string;
  /** Frame 0 rolls normally; later frames lock traits from first or previous scene (engine 2.2.0). */
  chainBase?: 'first' | 'previous';
  lock?: LockTrait[];
  /** One seed for every frame (`stable`, default) or a deterministic seed per frame (`boil`). */
  seedMode?: SeedMode;
  /**
   * Hosted output budget in bytes. Omit for CLI/local calls. Frames stop rendering as soon
   * as the collected PNG bytes exceed this, so an oversized request fails instead of hanging.
   */
  maxOutputBytes?: number;
  /**
   * Optional cancellation signal (MCP disconnect / `notifications/cancelled`). Checked between
   * frames so a cancelled call stops rendering promptly.
   */
  signal?: AbortSignal;
  /**
   * Optional per-frame recipe rewrite after the current frame image is injected
   * and before `parseRecipe`. Used by `retile_gif` `animate`.
   */
  mapRecipe?: (recipe: Recipe, frameIndex: number, frameCount: number) => Recipe;
  /**
   * Optional progress hook after each frame is rendered (1-based completed count).
   * Hosted MCP uses this for `notifications/progress` so clients can reset timeouts.
   */
  onProgress?: (completed: number, total: number) => void;
}

export function assertSequenceRecipe(recipe: Recipe, layer: number): void {
  if (!Number.isInteger(layer) || layer < 0 || layer >= recipe.layers.length) {
    const last = recipe.layers.length - 1;
    throw new Error(`triangle sequence: --layer ${layer} is outside this recipe (0..${last})`);
  }
  for (const [index, candidate] of recipe.layers.entries()) {
    if (candidate.designs.placement?.action === 'retry') {
      throw new Error(
        `triangle sequence: placement action "retry" on layer ${index} is not stable across frames. Use action "skip", or remove placement. Retried positions change with the image in engine 2.1.0.`
      );
    }
  }
}

/** Resolve injection targets: explicit `layers` wins; otherwise the single `layer`. */
export function sequenceInjectLayers(layer: number, layers?: readonly number[]): number[] {
  if (layers === undefined) return [layer];
  if (layers.length === 0) {
    throw new Error('triangle sequence: layers must list at least one layer index');
  }
  const seen = new Set<number>();
  for (const index of layers) {
    if (!Number.isInteger(index) || index < 0) {
      throw new Error(`triangle sequence: layers index ${String(index)} must be a non-negative integer`);
    }
    if (seen.has(index)) {
      throw new Error(`triangle sequence: layers contains duplicate index ${index}`);
    }
    seen.add(index);
  }
  return [...layers];
}

export function assertSequenceLayers(recipe: Recipe, layers: readonly number[]): void {
  for (const layer of layers) {
    assertSequenceRecipe(recipe, layer);
  }
}

export function assertSequenceFps(fps: number, options: { min?: number; max?: number } = {}): void {
  const min = options.min ?? Number.EPSILON;
  const max = options.max;
  if (!Number.isFinite(fps) || fps < min || (max !== undefined && fps > max)) {
    if (max !== undefined) {
      throw new Error(`triangle sequence: --fps must be a number from ${min} to ${max}`);
    }
    throw new Error('triangle sequence: --fps must be a positive number');
  }
}

/**
 * Render a same-seed frame sequence from in-memory PNG source frames.
 * Hashes each source buffer before fitting. Optionally writes CLI-compatible files.
 */
export function runSequenceFromFrames(input: RunSequenceFromFramesInput): RunSequenceResult {
  assertSequenceFps(input.fps);
  assertReleasedEngine(input.engineVersion);
  const injectLayers = sequenceInjectLayers(input.layer, input.layers);
  assertSequenceLayers(input.recipe, injectLayers);
  if (input.frames.length === 0) {
    throw new Error('triangle sequence: no frames to render');
  }
  const seedMode = input.seedMode ?? 'stable';
  if (seedMode === 'boil' && (input.chainBase !== undefined || input.lock !== undefined)) {
    throw new Error('triangle sequence: --seed-mode boil cannot be combined with --chain-base/--lock');
  }

  if (input.outDir !== undefined) {
    mkdirSync(input.outDir, { recursive: true });
  }

  const frames: SequenceFrameRecord[] = [];
  const scenes: Scene[] = [];
  const framePaths: string[] = [];
  const framePngs: Buffer[] = [];

  if (input.chainBase !== undefined && (input.lock === undefined || input.lock.length === 0)) {
    throw new Error('triangle sequence: --chain-base requires --lock');
  }
  if (input.lock !== undefined && input.chainBase === undefined) {
    throw new Error('triangle sequence: --lock requires --chain-base');
  }

  for (const [index, source] of input.frames.entries()) {
    if (input.signal?.aborted) {
      if (input.signal.reason instanceof Error) throw input.signal.reason;
      throw new DOMException('This operation was aborted', 'AbortError');
    }
    const label = source.label ?? `frame ${index}`;
    const sourceFrameHash = source.sourceFrameHash ?? createHash('sha256').update(source.bytes).digest('hex');
    if (source.sourceFrameHash !== undefined && !/^[0-9a-f]{64}$/.test(source.sourceFrameHash)) {
      throw new Error(`triangle sequence: ${label} sourceFrameHash must be lowercase sha256 hex`);
    }
    const uri = pngBytesToDataUri(fitPngBytes(source.bytes, label));
    let recipe: Recipe;
    try {
      let withImage = recipeWithFrameImages(input.recipe, injectLayers, uri);
      if (input.mapRecipe !== undefined) {
        withImage = input.mapRecipe(withImage, index, input.frames.length);
      }
      if (index > 0 && input.chainBase !== undefined && input.lock !== undefined) {
        const baseScene = input.chainBase === 'first' ? scenes[0] : scenes[index - 1];
        if (baseScene === undefined) {
          throw new Error(`triangle sequence: missing base scene for frame ${index}`);
        }
        const items = baseScene.items.map((item) => {
          if (item.id === undefined) {
            throw new Error(
              `triangle sequence: base scene for frame ${index} is missing item ids (engine 2.2.0+)`
            );
          }
          return { ...item, id: item.id };
        });
        withImage = {
          ...withImage,
          base: {
            scene: { ...baseScene, items },
            lock: input.lock
          }
        };
      }
      recipe = parseRecipe(withImage);
    } catch (error) {
      if (error instanceof RecipeError) {
        throw new Error(`triangle sequence: frame ${index} (${label}) ${error.message}`);
      }
      throw error;
    }
    const seed = frameSeed(input.seed, index, seedMode);
    const scene = generate(recipe, seed, input.engineVersion);
    if (scene.engineVersion !== input.engineVersion) {
      throw new Error(
        `triangle sequence: frame ${index} rendered with engine ${scene.engineVersion}, not the pinned ${input.engineVersion}`
      );
    }
    const file = `frame-${String(index).padStart(4, '0')}.png`;
    const png = renderPng(renderSvg(scene));
    framePngs.push(png);
    if (input.maxOutputBytes !== undefined) {
      const outputBytes = framePngs.reduce((total, frame) => total + frame.length, 0);
      assertSequenceOutputBudget(outputBytes, input.maxOutputBytes);
    }
    if (input.outDir !== undefined) {
      const framePath = join(input.outDir, file);
      writeFileSync(framePath, png);
      framePaths.push(framePath);
    }
    scenes.push(scene);
    frames.push({
      index,
      seed,
      engineVersion: scene.engineVersion,
      fps: input.fps,
      sourceFrameHash,
      file
    });
    input.onProgress?.(frames.length, input.frames.length);
  }

  const manifest: SequenceManifest = {
    seed: input.seed,
    ...(seedMode === 'boil' ? { seedMode } : {}),
    engineVersion: input.engineVersion,
    fps: input.fps,
    layer: injectLayers[0] ?? input.layer,
    input: input.input,
    frameCount: frames.length,
    sourceFrameCount: input.sourceFrameCount,
    truncated: input.truncated,
    sourceFrameHashAlgorithm: 'sha256',
    frames
  };

  let manifestPath = '';
  if (input.outDir !== undefined) {
    manifestPath = join(input.outDir, 'sequence.json');
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }

  return { manifest, manifestPath, framePaths, framePngs, scenes };
}

export function runSequence(input: RunSequenceInput): RunSequenceResult {
  if (!Number.isInteger(input.maxFrames) || input.maxFrames < 1 || input.maxFrames > SEQUENCE_FRAME_CAP) {
    throw new Error(`triangle sequence: --max-frames must be an integer from 1 to ${SEQUENCE_FRAME_CAP}`);
  }
  assertSequenceFps(input.fps);
  assertReleasedEngine(input.engineVersion);
  assertSequenceRecipe(input.recipe, input.layer);

  const listed = listFrames(input.framesPath, { fps: input.fps, maxFrames: input.maxFrames });
  try {
    return runSequenceFromFrames({
      frames: listed.paths.map((sourcePath) => ({
        bytes: readFileSync(sourcePath),
        label: basename(sourcePath)
      })),
      recipe: input.recipe,
      seed: input.seed,
      engineVersion: input.engineVersion,
      layer: input.layer,
      fps: input.fps,
      input: listed.input,
      sourceFrameCount: listed.sourceFrameCount,
      truncated: listed.truncated,
      outDir: input.outDir,
      chainBase: input.chainBase,
      lock: input.lock,
      seedMode: input.seedMode
    });
  } finally {
    listed.cleanup();
  }
}

function recipeWithFrameImages(recipe: Recipe, layerIndexes: readonly number[], uri: string): Recipe {
  const targets = new Set(layerIndexes);
  return {
    ...recipe,
    layers: recipe.layers.map((layer, index) => {
      if (!targets.has(index)) return layer;
      return {
        ...layer,
        designs: {
          ...layer.designs,
          image: {
            source: { type: 'data-uri', uri },
            fit: layer.designs.image?.fit ?? 'cover'
          }
        }
      };
    })
  };
}
