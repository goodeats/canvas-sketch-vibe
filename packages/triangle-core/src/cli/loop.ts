import { resolve } from 'node:path';
import { type Command, InvalidArgumentError } from 'commander';
import { newSeed, parseRecipe } from '../index.js';
import { DEFAULT_LOOP_FPS, DEFAULT_LOOP_FRAMES, LOOP_FRAME_CAP, runLoop } from '../sequence/run-loop.js';
import { positiveFps, positiveInt, print, readJson } from './helpers.js';

function finiteNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new InvalidArgumentError('expected a finite number');
  return parsed;
}

function loopFramesArg(value: string): number {
  const parsed = positiveInt(value);
  if (parsed > LOOP_FRAME_CAP) {
    throw new InvalidArgumentError(`cannot exceed ${LOOP_FRAME_CAP}`);
  }
  return parsed;
}

export function registerLoopCommand(program: Command): void {
  program
    .command('loop')
    .description(
      'walk one numeric recipe path through evenly spaced values at one seed and one exact engine pin. Writes local frame-NNNN.png files plus a sequence.json that triangle encode turns into a GIF or MP4. The default end-exclusive walk closes a periodic value such as wave phase back onto frame 0.'
    )
    .argument('<recipe>', 'recipe JSON file')
    .requiredOption(
      '--engine <semver>',
      'exact retained engine SemVer. Recipe files have no pin; this command does not fall back to the latest engine'
    )
    .requiredOption(
      '--param <path>',
      'dot-separated numeric recipe path to walk, for example layers.0.designs.fields.0.phase'
    )
    .option('--from <n>', 'first value', finiteNumber, 0)
    .option(
      '--to <n>',
      'value to walk toward (excluded by default so a periodic walk closes)',
      finiteNumber,
      1
    )
    .option('--frames <n>', `frame count (1..${LOOP_FRAME_CAP})`, loopFramesArg, DEFAULT_LOOP_FRAMES)
    .option('--fps <fps>', 'frames per second stored in sequence.json', positiveFps, DEFAULT_LOOP_FPS)
    .option('-s, --seed <seed>', 'seed held across every frame (default: one fresh seed)')
    .option(
      '--width <px>',
      'render each PNG at this pixel width (aspect preserved; use 3840 for 4K)',
      positiveInt
    )
    .option('--no-loop', 'include the end value and render a finite walk instead of closing the cycle')
    .option('-o, --out <dir>', 'output directory', 'loop')
    .action(
      (
        recipeFile: string,
        options: {
          engine: string;
          param: string;
          from: number;
          to: number;
          frames: number;
          fps: number;
          seed?: string;
          width?: number;
          loop: boolean;
          out: string;
        }
      ) => {
        const recipe = parseRecipe(readJson(recipeFile));
        const seed = options.seed ?? newSeed();
        const outDir = resolve(options.out);
        const result = runLoop({
          recipe,
          seed,
          engineVersion: options.engine,
          param: options.param,
          from: options.from,
          to: options.to,
          frames: options.frames,
          fps: options.fps,
          loop: options.loop,
          outDir,
          ...(options.width !== undefined ? { width: options.width } : {})
        });
        for (const warning of result.warnings) console.error(warning);
        print({
          seed: result.manifest.seed,
          engineVersion: result.manifest.engineVersion,
          param: options.param,
          from: options.from,
          to: options.to,
          frames: result.manifest.frameCount,
          fps: result.manifest.fps,
          loop: options.loop,
          width: options.width ?? null,
          warnings: result.warnings,
          manifest: result.manifestPath,
          outDir
        });
      }
    );
}
