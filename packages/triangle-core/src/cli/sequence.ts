import { resolve } from 'node:path';
import { type Command, InvalidArgumentError } from 'commander';
import { newSeed, parseRecipe } from '../index.js';
import { DEFAULT_SEQUENCE_FPS, runSequence, SEQUENCE_FRAME_CAP } from '../sequence/run-sequence.js';
import type { SeedMode } from '../sequence/seed-mode.js';
import {
  chainBaseMode,
  LOCK_TRAITS,
  layerIndex,
  maxFramesArg,
  parseLockList,
  positiveFps,
  print,
  readJson,
  seedModeArg
} from './helpers.js';

export function registerSequenceCommand(program: Command): void {
  program
    .command('sequence')
    .description(
      'rotoscope PNG frames, or a video/GIF via ffmpeg, into one layer at one seed and one exact engine pin. Writes local PNG frames and sequence.json. Does not use the database.'
    )
    .argument('<frames>', 'directory of PNG frames, or a video/GIF when ffmpeg is on PATH')
    .argument('<recipe>', 'base recipe JSON file')
    .requiredOption(
      '--engine <semver>',
      'exact retained engine SemVer. Recipe files have no pin; this command does not fall back to the latest engine'
    )
    .option('-s, --seed <seed>', 'base seed (default: one fresh seed)')
    .option(
      '--seed-mode <mode>',
      'stable: one seed for every frame (default). boil: a deterministic new seed per frame so geometry re-rolls each frame',
      seedModeArg,
      'stable'
    )
    .option('--layer <index>', 'layer whose designs.image receives each frame', layerIndex, 0)
    .option(
      '--fps <fps>',
      'frames per second stored in sequence.json; ffmpeg samples video and GIF input at this rate',
      positiveFps,
      DEFAULT_SEQUENCE_FPS
    )
    .option(
      '--max-frames <n>',
      `maximum frames to render (hard cap ${SEQUENCE_FRAME_CAP})`,
      maxFramesArg,
      SEQUENCE_FRAME_CAP
    )
    .option(
      '--chain-base <mode>',
      'lock later frames to frame 0 (first) or the previous frame (previous); requires --lock (engine 2.2.0)',
      chainBaseMode
    )
    .option('--lock <traits>', `comma-separated traits for --chain-base (${LOCK_TRAITS.join(',')})`)
    .option('-o, --out <dir>', 'output directory', 'sequence')
    .action(
      (
        framesPath: string,
        recipeFile: string,
        options: {
          engine: string;
          seed?: string;
          seedMode: SeedMode;
          layer: number;
          fps: number;
          maxFrames: number;
          out: string;
          chainBase?: 'first' | 'previous';
          lock?: string;
        }
      ) => {
        if (options.seedMode === 'boil' && (options.chainBase !== undefined || options.lock !== undefined)) {
          throw new InvalidArgumentError(
            'triangle sequence: --seed-mode boil cannot be combined with --chain-base/--lock'
          );
        }
        if (options.chainBase !== undefined && options.lock === undefined) {
          throw new InvalidArgumentError('--chain-base requires --lock');
        }
        if (options.lock !== undefined && options.chainBase === undefined) {
          throw new InvalidArgumentError('--lock requires --chain-base');
        }
        const recipe = parseRecipe(readJson(recipeFile));
        const seed = options.seed ?? newSeed();
        const result = runSequence({
          framesPath,
          recipe,
          seed,
          engineVersion: options.engine,
          layer: options.layer,
          fps: options.fps,
          maxFrames: options.maxFrames,
          outDir: resolve(options.out),
          seedMode: options.seedMode,
          ...(options.chainBase !== undefined && options.lock !== undefined
            ? { chainBase: options.chainBase, lock: parseLockList(options.lock) }
            : {})
        });
        print({
          seed: result.manifest.seed,
          seedMode: result.manifest.seedMode ?? options.seedMode,
          engineVersion: result.manifest.engineVersion,
          fps: result.manifest.fps,
          layer: result.manifest.layer,
          frameCount: result.manifest.frameCount,
          sourceFrameCount: result.manifest.sourceFrameCount,
          truncated: result.manifest.truncated,
          chainBase: options.chainBase ?? null,
          lock: options.lock ? parseLockList(options.lock) : null,
          manifest: result.manifestPath,
          frames: result.framePaths
        });
      }
    );
}
