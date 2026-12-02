import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Command } from 'commander';
import { ENGINE_VERSION, newSeed, parseRecipe, type Recipe } from '../index.js';
import { sweep } from '../sweep/index.js';
import { positiveInt, print, readJson, sweepValues } from './helpers.js';
import type { GetStore } from './types.js';

export function registerSweepCommand(program: Command, db: GetStore): void {
  program
    .command('sweep')
    .description(
      'vary one recipe JSON path across values at one seed; writes one PNG per value plus a labeled contact-sheet PNG. Ephemeral: reads a stored recipe if the ref is not a file, never writes rolls.'
    )
    .argument('<recipe>', 'recipe JSON file, or the name/id of a stored recipe')
    .option('-s, --seed <seed>', 'seed held across every value (default: one fresh seed)')
    .requiredOption(
      '--param <path>',
      'dot-separated recipe path to vary, for example layers.0.designs.size.max'
    )
    .requiredOption('--values <values>', 'comma-separated replacement values', sweepValues)
    .option('-o, --out <dir>', 'output directory', 'sweeps')
    .option('--columns <n>', 'contact-sheet columns (default: 4, capped at the value count)', positiveInt)
    .action(
      (
        ref: string,
        options: { seed?: string; param: string; values: string[]; out: string; columns?: number }
      ) => {
        let recipe: Recipe;
        let engineVersion = ENGINE_VERSION;
        if (existsSync(ref)) {
          recipe = parseRecipe(readJson(ref));
        } else {
          const revision = db().getRevision(ref);
          ({ recipe } = revision);
          engineVersion = revision.engineVersion;
        }

        const seed = options.seed ?? newSeed();
        const result = sweep(recipe, seed, options.param, options.values, {
          engineVersion,
          ...(options.columns !== undefined ? { columns: options.columns } : {})
        });

        const outDir = resolve(options.out);
        mkdirSync(outDir, { recursive: true });
        const frames = result.frames.map((frame) => {
          const path = join(outDir, frame.file);
          writeFileSync(path, frame.png);
          return { index: frame.index, value: frame.value, items: frame.scene.items.length, path };
        });
        const contactSheet = join(outDir, result.contactSheet.file);
        writeFileSync(contactSheet, result.contactSheet.png);

        print({
          seed: result.seed,
          param: result.param,
          engineVersion: result.engineVersion,
          contactSheet,
          width: result.contactSheet.width,
          height: result.contactSheet.height,
          columns: result.contactSheet.columns,
          rows: result.contactSheet.rows,
          frames
        });
      }
    );
}
