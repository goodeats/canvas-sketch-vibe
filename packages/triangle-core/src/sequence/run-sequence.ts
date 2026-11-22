import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { assertReleasedEngine } from '../engines.js';
import { generate } from '../generate.js';
import { parseRecipe, type Recipe, RecipeError } from '../recipe/parse-recipe.js';
import { renderPng } from '../render/render-png.js';
import { renderSvg } from '../render/render-svg.js';
import type { Scene } from '../scene.js';
import { fitPngBytes, pngBytesToDataUri } from './fit-png.js';
import { listFrames } from './frame-source.js';

export const SEQUENCE_FRAME_CAP = 240;
export const DEFAULT_SEQUENCE_FPS = 12;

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
  engineVersion: string;
  fps: number;
  layer: number;
  input: 'png-directory' | 'video';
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

export function runSequence(input: RunSequenceInput): RunSequenceResult {
  if (!Number.isInteger(input.maxFrames) || input.maxFrames < 1 || input.maxFrames > SEQUENCE_FRAME_CAP) {
    throw new Error(`triangle sequence: --max-frames must be an integer from 1 to ${SEQUENCE_FRAME_CAP}`);
  }
  if (!Number.isFinite(input.fps) || input.fps <= 0) {
    throw new Error('triangle sequence: --fps must be a positive number');
  }
  assertReleasedEngine(input.engineVersion);
  assertSequenceRecipe(input.recipe, input.layer);

  const listed = listFrames(input.framesPath, { fps: input.fps, maxFrames: input.maxFrames });
  try {
    mkdirSync(input.outDir, { recursive: true });
    const frames: SequenceFrameRecord[] = [];
    const scenes: Scene[] = [];
    const framePaths: string[] = [];

    for (const [index, sourcePath] of listed.paths.entries()) {
      const sourceBytes = readFileSync(sourcePath);
      const sourceFrameHash = createHash('sha256').update(sourceBytes).digest('hex');
      const label = basename(sourcePath);
      const uri = pngBytesToDataUri(fitPngBytes(sourceBytes, label));
      let recipe: Recipe;
      try {
        recipe = parseRecipe(recipeWithFrameImage(input.recipe, input.layer, uri));
      } catch (error) {
        if (error instanceof RecipeError) {
          throw new Error(`triangle sequence: frame ${index} (${label}) ${error.message}`);
        }
        throw error;
      }
      const scene = generate(recipe, input.seed, input.engineVersion);
      if (scene.engineVersion !== input.engineVersion) {
        throw new Error(
          `triangle sequence: frame ${index} rendered with engine ${scene.engineVersion}, not the pinned ${input.engineVersion}`
        );
      }
      const file = `frame-${String(index).padStart(4, '0')}.png`;
      const framePath = join(input.outDir, file);
      writeFileSync(framePath, renderPng(renderSvg(scene)));
      framePaths.push(framePath);
      scenes.push(scene);
      frames.push({
        index,
        seed: input.seed,
        engineVersion: scene.engineVersion,
        fps: input.fps,
        sourceFrameHash,
        file
      });
    }

    const manifest: SequenceManifest = {
      seed: input.seed,
      engineVersion: input.engineVersion,
      fps: input.fps,
      layer: input.layer,
      input: listed.input,
      frameCount: frames.length,
      sourceFrameCount: listed.sourceFrameCount,
      truncated: listed.truncated,
      sourceFrameHashAlgorithm: 'sha256',
      frames
    };
    const manifestPath = join(input.outDir, 'sequence.json');
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    return { manifest, manifestPath, framePaths, scenes };
  } finally {
    listed.cleanup();
  }
}

function recipeWithFrameImage(recipe: Recipe, layerIndex: number, uri: string): Recipe {
  return {
    ...recipe,
    layers: recipe.layers.map((layer, index) => {
      if (index !== layerIndex) return layer;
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
