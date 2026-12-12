import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { type Command, InvalidArgumentError, Option } from 'commander';
import {
  ENGINE_VERSION,
  ExportWidthError,
  generate,
  newSeed,
  parseExportPixelWidth,
  parseRecipe,
  type Recipe
} from '../index.js';
import { exportRoll } from '../png.js';
import { LOCK_TRAITS, parseLockList, positiveInt, print, readJson } from './helpers.js';
import type { GetStore } from './types.js';

function exportWidthArg(value: string): number {
  try {
    const width = parseExportPixelWidth(value);
    if (width === undefined) throw new InvalidArgumentError('expected a pixel width');
    return width;
  } catch (error) {
    if (error instanceof ExportWidthError) throw new InvalidArgumentError(error.message);
    throw error;
  }
}

export function registerRollCommand(program: Command, db: GetStore): void {
  program
    .command('roll')
    .description('generate rolls of a recipe file or stored recipe; prints one JSON line per roll')
    .argument('<recipe>', 'recipe JSON file, or the name/id of a stored recipe')
    .option('-s, --seed <seed>', 'seed to reproduce a roll (default: random)')
    .option('-n, --count <n>', 'number of rolls with fresh seeds', positiveInt, 1)
    .option('-o, --out <dir>', 'output directory', 'rolls')
    .addOption(
      new Option('-f, --format <format>', 'files to write')
        .choices(['svg', 'png', 'both', 'none'])
        .default('both')
    )
    .option('-w, --width <px>', 'PNG width in pixels (default: canvas width)', exportWidthArg)
    .option('--scene', 'also write the scene JSON next to the other outputs')
    .option('--plot', 'also write a plotter SVG with outlines grouped by ink colour')
    .option('--scene-out <file>', 'write the resolved scene JSON to this path')
    .option('--base <scene.json>', 'resolved scene JSON used as recipe.base.scene (engine 2.2.0)')
    .option('--lock <traits>', `comma-separated traits to pin from --base (${LOCK_TRAITS.join(',')})`)
    .option(
      '--save',
      'store each roll (PNG + seed + engine version + scene); a recipe file is saved as a revision first'
    )
    .action(
      (
        ref: string,
        options: {
          seed?: string;
          count: number;
          out: string;
          format: 'svg' | 'png' | 'both' | 'none';
          width?: number;
          scene?: boolean;
          plot?: boolean;
          sceneOut?: string;
          base?: string;
          lock?: string;
          save?: boolean;
        }
      ) => {
        if (options.seed !== undefined && options.count > 1) {
          throw new InvalidArgumentError('--seed reproduces one roll; drop --count or --seed');
        }
        if (options.base !== undefined && options.lock === undefined) {
          throw new InvalidArgumentError('--base requires --lock');
        }
        if (options.lock !== undefined && options.base === undefined) {
          throw new InvalidArgumentError('--lock requires --base');
        }

        let recipe: Recipe;
        let name: string;
        let stored: { revisionId: string; revision: number; engineVersion: string } | undefined;
        let engineVersion = ENGINE_VERSION;
        if (existsSync(ref)) {
          const json = readJson(ref);
          recipe = parseRecipe(json);
          name = recipe.name ?? basename(ref, '.json');
          if (options.save) {
            // Do not persist generate-time base on the stored revision.
            const { base: _base, ...withoutBase } = json as Record<string, unknown>;
            stored = db().saveRecipe(withoutBase, { name }).revision;
            engineVersion = stored.engineVersion;
          }
        } else {
          const revision = db().getRevision(ref);
          ({ recipe, name } = revision);
          engineVersion = revision.engineVersion;
          if (options.save) stored = revision;
        }

        if (options.base !== undefined && options.lock !== undefined) {
          const baseScene = readJson(options.base);
          recipe = parseRecipe({
            ...recipe,
            base: {
              scene: baseScene,
              lock: parseLockList(options.lock)
            }
          });
        }

        const outDir = resolve(options.out);
        if (options.format !== 'none' || options.scene || options.plot || options.sceneOut) {
          mkdirSync(outDir, { recursive: true });
        }

        for (let roll = 0; roll < options.count; roll += 1) {
          const seed = options.seed ?? newSeed();
          const scene = generate(recipe, seed, engineVersion);
          const fileBase = join(outDir, `${name}-${seed}`);
          const written: Record<string, string> = {};

          let png: Buffer | undefined;
          const needPng = options.format === 'png' || options.format === 'both' || options.save === true;
          const needSvg = options.format === 'svg' || options.format === 'both';
          if (needPng || needSvg) {
            const artifacts = exportRoll({
              scene,
              canvasWidth: recipe.canvas.width,
              canvasHeight: recipe.canvas.height,
              width: options.width,
              format: needPng && needSvg ? 'both' : needPng ? 'png' : 'svg'
            });
            for (const artifact of artifacts) {
              if (artifact.kind === 'png') {
                png = artifact.data as Buffer;
                if (options.format === 'png' || options.format === 'both') {
                  written.png = `${fileBase}.png`;
                  writeFileSync(written.png, png);
                }
              } else if (artifact.kind === 'svg') {
                written.svg = `${fileBase}.svg`;
                writeFileSync(written.svg, artifact.data);
              }
            }
          }

          if (options.scene) {
            written.scene = `${fileBase}.scene.json`;
            writeFileSync(written.scene, JSON.stringify(scene));
          }
          if (options.plot) {
            const plot = exportRoll({
              scene,
              canvasWidth: recipe.canvas.width,
              canvasHeight: recipe.canvas.height,
              plot: true
            })[0];
            if (!plot) throw new Error('exportRoll returned no plot artifact');
            written.plot = `${fileBase}.plot.svg`;
            writeFileSync(written.plot, plot.data);
          }
          if (options.sceneOut) {
            const sceneOut = resolve(options.sceneOut);
            mkdirSync(dirname(sceneOut), { recursive: true });
            writeFileSync(sceneOut, `${JSON.stringify(scene, null, 2)}\n`);
            written.sceneOut = sceneOut;
          }

          const saved =
            stored && png
              ? {
                  rollId: db().addRoll({
                    revisionId: stored.revisionId,
                    seed,
                    engineVersion: scene.engineVersion,
                    itemCount: scene.items.length,
                    png,
                    pngWidth: options.width ?? recipe.canvas.width,
                    scene
                  }).id,
                  recipe: name,
                  revision: stored.revision
                }
              : {};

          print({
            seed,
            items: scene.items.length,
            engineVersion: scene.engineVersion,
            ...saved,
            ...written
          });
        }
      }
    );
}
