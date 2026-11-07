import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Command, InvalidArgumentError, Option } from 'commander';
import {
  assertCanRerenderRoll,
  CLI_RERENDER_RECOVERY_HINT,
  ENGINE_VERSION,
  generate,
  newSeed,
  parseRecipe,
  type Recipe,
  RecipeError,
  renderSvg
} from './index.js';
import { renderPng } from './render/render-png.js';
import { DEFAULT_DB_PATH, openStore, type RecipeStore } from './store/index.js';

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new RecipeError(`could not read ${file}: ${(error as Error).message}`);
  }
}

function positiveInt(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new InvalidArgumentError('expected a positive integer');
  return parsed;
}

const print = (value: unknown) => console.log(JSON.stringify(value));
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const program = new Command()
  .name('triangle')
  .description('Headless triangle recipe engine')
  .version(ENGINE_VERSION)
  .option('--db <path>', `SQLite file (default: $ART_DB_PATH or ${DEFAULT_DB_PATH})`);

let store: RecipeStore | undefined;
const db = (): RecipeStore => {
  store ??= openStore(program.opts<{ db?: string }>().db);
  return store;
};

program
  .command('validate')
  .description('check a recipe against the schema')
  .argument('<recipe>', 'recipe JSON file')
  .action((file: string) => {
    const recipe = parseRecipe(readJson(file));
    print({ ok: true, schemaVersion: recipe.schemaVersion, name: recipe.name ?? null });
  });

program
  .command('save')
  .description('save a recipe file as a new revision (no-op when unchanged)')
  .argument('<recipe>', 'recipe JSON file')
  .option('--name <name>', 'stored name (default: "name" in the JSON, else the file name)')
  .action((file: string, options: { name?: string }) => {
    const json = readJson(file);
    const name = options.name ?? parseRecipe(json).name ?? basename(file, '.json');
    const { revision, created } = db().saveRecipe(json, { name });
    print({
      name: revision.name,
      recipeId: revision.recipeId,
      revision: revision.revision,
      schemaVersion: revision.recipe.schemaVersion,
      created
    });
  });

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
  .option('-w, --width <px>', 'PNG width in pixels (default: canvas width)', positiveInt)
  .option('--scene', 'also write the scene JSON')
  .option(
    '--save',
    'store each roll (PNG + seed + engine version); a recipe file is saved as a revision first'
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
        save?: boolean;
      }
    ) => {
      if (options.seed !== undefined && options.count > 1) {
        throw new InvalidArgumentError('--seed reproduces one roll; drop --count or --seed');
      }

      let recipe: Recipe;
      let name: string;
      let stored: { revisionId: string; revision: number } | undefined;
      if (existsSync(ref)) {
        const json = readJson(ref);
        recipe = parseRecipe(json);
        name = recipe.name ?? basename(ref, '.json');
        if (options.save) stored = db().saveRecipe(json, { name }).revision;
      } else {
        const revision = db().getRevision(ref);
        ({ recipe, name } = revision);
        if (options.save) stored = revision;
      }

      const outDir = resolve(options.out);
      if (options.format !== 'none' || options.scene) mkdirSync(outDir, { recursive: true });

      for (let roll = 0; roll < options.count; roll += 1) {
        const seed = options.seed ?? newSeed();
        const scene = generate(recipe, seed);
        const svg = renderSvg(scene);
        const png =
          options.format === 'png' || options.format === 'both' || options.save
            ? renderPng(svg, { width: options.width })
            : undefined;
        const base = join(outDir, `${name}-${seed}`);
        const written: Record<string, string> = {};

        if (options.format === 'svg' || options.format === 'both') {
          written.svg = `${base}.svg`;
          writeFileSync(written.svg, svg);
        }
        if (png && (options.format === 'png' || options.format === 'both')) {
          written.png = `${base}.png`;
          writeFileSync(written.png, png);
        }
        if (options.scene) {
          written.scene = `${base}.scene.json`;
          writeFileSync(written.scene, JSON.stringify(scene));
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
                  pngWidth: options.width ?? recipe.canvas.width
                }).id,
                recipe: name,
                revision: stored.revision
              }
            : {};

        print({ seed, items: scene.items.length, engineVersion: scene.engineVersion, ...saved, ...written });
      }
    }
  );

program
  .command('recipes')
  .description('list stored recipes, one JSON line each')
  .action(() => {
    for (const recipe of db().listRecipes()) print(recipe);
  });

program
  .command('rolls')
  .description('list stored rolls, newest first, one JSON line each')
  .argument('[recipe]', 'only rolls of this stored recipe (name or id)')
  .option('--starred', 'only starred rolls')
  .option('-l, --limit <n>', 'maximum rows', positiveInt, 50)
  .action((recipe: string | undefined, options: { starred?: boolean; limit: number }) => {
    for (const roll of db().listRolls({ recipe, starred: options.starred, limit: options.limit }))
      print(roll);
  });

for (const [command, starred] of [
  ['star', true],
  ['unstar', false]
] as const) {
  program
    .command(command)
    .description(starred ? 'star a stored roll' : 'remove the star from a stored roll')
    .argument('<rollId>')
    .action((rollId: string) => print(db().setStarred(rollId, starred)));
}

program
  .command('export')
  .description('print a stored recipe revision as JSON (exactly as saved)')
  .argument('<recipe>', 'stored recipe name or id')
  .option('-r, --revision <n>', 'revision number (default: latest)', positiveInt)
  .option('-o, --out <file>', 'write to a file instead of stdout')
  .action((ref: string, options: { revision?: number; out?: string }) => {
    const json = `${JSON.stringify(db().getRevision(ref, options.revision).json, null, 2)}\n`;
    if (options.out) {
      writeFileSync(options.out, json);
      print({ path: resolve(options.out) });
    } else {
      process.stdout.write(json);
    }
  });

program
  .command('export-roll')
  .description('write the stored PNG of a roll, or re-render it at another width')
  .argument('<rollId>')
  .option('-o, --out <dir>', 'output directory', 'rolls')
  .option(
    '-w, --width <px>',
    're-render at this width from the revision + seed (this engine or a certified compatible pair only)',
    positiveInt
  )
  .action((rollId: string, options: { out: string; width?: number }) => {
    const stored = db().getRollPng(rollId);
    const { roll } = stored;
    let png = stored.png;
    if (options.width !== undefined && options.width !== roll.pngWidth) {
      assertCanRerenderRoll({
        rollId,
        storedEngine: roll.engineVersion,
        width: options.width,
        recoveryHint: CLI_RERENDER_RECOVERY_HINT
      });
      const { recipe } = db().getRevision(roll.recipe, roll.revision);
      png = renderPng(renderSvg(generate(recipe, roll.seed)), { width: options.width });
    }
    mkdirSync(resolve(options.out), { recursive: true });
    const width = options.width ?? roll.pngWidth;
    const path = resolve(options.out, `${roll.recipe}-r${roll.revision}-${roll.seed}-${width}.png`);
    writeFileSync(path, png);
    print({ ...roll, path, width });
  });

try {
  await program.parseAsync();
} catch (error) {
  console.error(
    error instanceof RecipeError ? `invalid recipe:\n${error.message}` : (error as Error).message
  );
  process.exitCode = 1;
} finally {
  store?.close();
}
