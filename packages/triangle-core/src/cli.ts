import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Command, InvalidArgumentError, Option } from 'commander';
import {
  ENGINE_VERSION,
  generate,
  newSeed,
  parseRecipe,
  type Recipe,
  RecipeError,
  renderSvg
} from './index.js';
import { renderPng } from './render/render-png.js';

function readRecipe(file: string): Recipe {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new RecipeError(`could not read ${file}: ${(error as Error).message}`);
  }
  return parseRecipe(json);
}

function positiveInt(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new InvalidArgumentError('expected a positive integer');
  return parsed;
}

const program = new Command()
  .name('triangle')
  .description('Headless triangle recipe engine')
  .version(ENGINE_VERSION);

program
  .command('validate')
  .description('check a recipe against the schema')
  .argument('<recipe>', 'recipe JSON file')
  .action((file: string) => {
    const recipe = readRecipe(file);
    console.log(JSON.stringify({ ok: true, schemaVersion: recipe.schemaVersion, name: recipe.name ?? null }));
  });

program
  .command('roll')
  .description('generate one or more rolls of a recipe; prints one JSON line per roll')
  .argument('<recipe>', 'recipe JSON file')
  .option('-s, --seed <seed>', 'seed to reproduce a roll (default: random)')
  .option('-n, --count <n>', 'number of rolls with fresh seeds', positiveInt, 1)
  .option('-o, --out <dir>', 'output directory', 'rolls')
  .addOption(
    new Option('-f, --format <format>', 'files to write').choices(['svg', 'png', 'both']).default('both')
  )
  .option('-w, --width <px>', 'PNG width in pixels (default: canvas width)', positiveInt)
  .option('--scene', 'also write the scene JSON')
  .action(
    (
      file: string,
      options: {
        seed?: string;
        count: number;
        out: string;
        format: 'svg' | 'png' | 'both';
        width?: number;
        scene?: boolean;
      }
    ) => {
      if (options.seed !== undefined && options.count > 1) {
        throw new InvalidArgumentError('--seed reproduces one roll; drop --count or --seed');
      }
      const recipe = readRecipe(file);
      const name = recipe.name ?? basename(file, '.json');
      const outDir = resolve(options.out);
      mkdirSync(outDir, { recursive: true });

      for (let roll = 0; roll < options.count; roll += 1) {
        const seed = options.seed ?? newSeed();
        const scene = generate(recipe, seed);
        const svg = renderSvg(scene);
        const base = join(outDir, `${name}-${seed}`);
        const written: Record<string, string> = {};

        if (options.format !== 'png') {
          written.svg = `${base}.svg`;
          writeFileSync(written.svg, svg);
        }
        if (options.format !== 'svg') {
          written.png = `${base}.png`;
          writeFileSync(written.png, renderPng(svg, { width: options.width }));
        }
        if (options.scene) {
          written.scene = `${base}.scene.json`;
          writeFileSync(written.scene, JSON.stringify(scene));
        }

        console.log(
          JSON.stringify({ seed, items: scene.items.length, engineVersion: scene.engineVersion, ...written })
        );
      }
    }
  );

try {
  await program.parseAsync();
} catch (error) {
  console.error(
    error instanceof RecipeError ? `invalid recipe:\n${error.message}` : (error as Error).message
  );
  process.exitCode = 1;
}
