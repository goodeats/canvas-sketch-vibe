import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { Command, InvalidArgumentError, Option } from 'commander';
import {
  assertReleasedEngine,
  CLI_RERENDER_RECOVERY_HINT,
  ENGINE_VERSION,
  generate,
  generatePinned,
  newSeed,
  PRINT_PRESET_IDS,
  parseRecipe,
  type Recipe,
  RecipeError,
  renderPlotSvg,
  renderPrintSvg,
  renderSvg,
  resolvePrintSize,
  validateRecipe
} from './index.js';
import { renderPng } from './render/render-png.js';
import { encodeSequence } from './sequence/encode.js';
import { DEFAULT_SEQUENCE_FPS, runSequence, SEQUENCE_FRAME_CAP } from './sequence/run-sequence.js';
import { DEFAULT_DB_PATH, openStore, type RecipeStore } from './store/index.js';
import { sweep } from './sweep/index.js';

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

function layerIndex(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new InvalidArgumentError('expected a layer index (0 or greater)');
  }
  return parsed;
}

function positiveFps(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new InvalidArgumentError('expected a positive number');
  return parsed;
}

function maxFramesArg(value: string): number {
  const parsed = positiveInt(value);
  if (parsed > SEQUENCE_FRAME_CAP) {
    throw new InvalidArgumentError(`cannot exceed ${SEQUENCE_FRAME_CAP}`);
  }
  return parsed;
}

function sweepValues(value: string): string[] {
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length === 0 || parts.some((part) => part.length === 0)) {
    throw new InvalidArgumentError('expected a comma-separated list of values');
  }
  return parts;
}

const LOCK_TRAITS = ['position', 'size', 'rotation', 'fill', 'stroke', 'line'] as const;

function parseLockList(value: string): Array<(typeof LOCK_TRAITS)[number]> {
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) throw new InvalidArgumentError('expected at least one lock trait');
  const allowed = new Set<string>(LOCK_TRAITS);
  for (const part of parts) {
    if (!allowed.has(part)) {
      throw new InvalidArgumentError(`unknown lock trait "${part}" (expected ${LOCK_TRAITS.join(', ')})`);
    }
  }
  return parts as Array<(typeof LOCK_TRAITS)[number]>;
}

function chainBaseMode(value: string): 'first' | 'previous' {
  if (value === 'first' || value === 'previous') return value;
  throw new InvalidArgumentError('expected first or previous');
}

function svgAtWidth(
  svg: string,
  width: number | undefined,
  canvasWidth: number,
  canvasHeight: number
): string {
  if (width === undefined || width === canvasWidth) return svg;
  const height = Math.max(1, Math.round((width * canvasHeight) / canvasWidth));
  return svg.replace(/^(<svg\b[^>]*?)\swidth="\d+"\sheight="\d+"/, `$1 width="${width}" height="${height}"`);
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
  .description('check a recipe against the schema and the current engine item budget')
  .argument('<recipe>', 'recipe JSON file')
  .action((file: string) => {
    const { recipe, warnings } = validateRecipe(readJson(file));
    print({ ok: true, schemaVersion: recipe.schemaVersion, name: recipe.name ?? null, warnings });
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
      engineVersion: revision.engineVersion,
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
        const svg = renderSvg(scene);
        const png =
          options.format === 'png' || options.format === 'both' || options.save
            ? renderPng(svg, { width: options.width })
            : undefined;
        const fileBase = join(outDir, `${name}-${seed}`);
        const written: Record<string, string> = {};

        if (options.format === 'svg' || options.format === 'both') {
          written.svg = `${fileBase}.svg`;
          writeFileSync(written.svg, svg);
        }
        if (png && (options.format === 'png' || options.format === 'both')) {
          written.png = `${fileBase}.png`;
          writeFileSync(written.png, png);
        }
        if (options.scene) {
          written.scene = `${fileBase}.scene.json`;
          writeFileSync(written.scene, JSON.stringify(scene));
        }
        if (options.plot) {
          written.plot = `${fileBase}.plot.svg`;
          writeFileSync(written.plot, renderPlotSvg(scene));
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

        print({ seed, items: scene.items.length, engineVersion: scene.engineVersion, ...saved, ...written });
      }
    }
  );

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
  .option('-s, --seed <seed>', 'seed locked across every frame (default: one fresh seed)')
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
        layer: number;
        fps: number;
        maxFrames: number;
        out: string;
        chainBase?: 'first' | 'previous';
        lock?: string;
      }
    ) => {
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
        ...(options.chainBase !== undefined && options.lock !== undefined
          ? { chainBase: options.chainBase, lock: parseLockList(options.lock) }
          : {})
      });
      print({
        seed: result.manifest.seed,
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

program
  .command('encode')
  .description(
    'encode a triangle sequence directory (frame-NNNN.png + sequence.json) to GIF and/or MP4. Does not use the database or re-render frames.'
  )
  .argument('<sequence-dir>', 'directory written by triangle sequence')
  .option('--gif', 'write sequence.gif (pure JS; no ffmpeg)')
  .option('--mp4', 'write sequence.mp4 (requires ffmpeg on PATH)')
  .option('--dither', 'Floyd–Steinberg dither when building the GIF palette (off by default)')
  .option(
    '--fps <fps>',
    'override sequence.json fps for encoder timing only; does not rewrite the manifest',
    positiveFps
  )
  .option('-o, --out <dir>', 'output directory (default: the sequence directory)')
  .action(
    (
      sequenceDir: string,
      options: { gif?: boolean; mp4?: boolean; dither?: boolean; fps?: number; out?: string }
    ) => {
      const result = encodeSequence({
        sequenceDir,
        gif: options.gif,
        mp4: options.mp4,
        dither: options.dither,
        fps: options.fps,
        outDir: options.out
      });
      print(result);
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
  .command('upgrade')
  .description(
    'pin a copy of a stored recipe revision to a retained engine (default: this engine); the original revision is unchanged'
  )
  .argument('<recipe>', 'stored recipe name or id')
  .option('-r, --revision <n>', 'revision to copy (default: latest)', positiveInt)
  .option('--to <engineVersion>', 'target retained engine SemVer', ENGINE_VERSION)
  .action((ref: string, options: { revision?: number; to: string }) => {
    assertReleasedEngine(options.to);
    const { original, revision, created } = db().upgradeRevision(ref, {
      revision: options.revision,
      engineVersion: options.to
    });
    print({
      name: revision.name,
      originalRevision: original.revision,
      originalEngineVersion: original.engineVersion,
      revision: revision.revision,
      engineVersion: revision.engineVersion,
      created
    });
  });

program
  .command('upgrade-roll')
  .description(
    're-roll a stored roll with a retained engine into a new roll (default: this engine); the original roll is unchanged'
  )
  .argument('<rollId>')
  .option('--to <engineVersion>', 'target retained engine SemVer', ENGINE_VERSION)
  .action((rollId: string, options: { to: string }) => {
    assertReleasedEngine(options.to);
    const { roll: source, png: originalPng } = db().getRollPng(rollId);
    const sourceRevision = db().getRevision(source.recipe, source.revision);
    const scene = generate(sourceRevision.recipe, source.seed, options.to);
    const png = renderPng(renderSvg(scene));
    const upgraded = db().upgradeRoll({
      rollId,
      engineVersion: scene.engineVersion,
      itemCount: scene.items.length,
      png,
      pngWidth: sourceRevision.recipe.canvas.width,
      scene
    });
    print({
      originalRollId: source.id,
      originalRevision: source.revision,
      originalEngineVersion: source.engineVersion,
      originalPngBytes: originalPng.byteLength,
      rollId: upgraded.roll.id,
      recipe: upgraded.roll.recipe,
      revision: upgraded.revision.revision,
      engineVersion: upgraded.roll.engineVersion,
      createdRevision: upgraded.createdRevision,
      seed: upgraded.roll.seed,
      parentRollId: upgraded.roll.parentRollId
    });
  });

program
  .command('export-roll')
  .description(
    'write the stored PNG of a roll, re-render it at another width or print size, or write a plot SVG'
  )
  .argument('<rollId>')
  .option('-o, --out <dir>', 'output directory', 'rolls')
  .option(
    '-w, --width <px>',
    "re-render at this width from the revision + seed using the roll's exact pinned engine",
    positiveInt
  )
  .option('--plot', 'write a plotter SVG (outlines grouped by ink colour) instead of the PNG')
  .option(
    '-s, --size <preset>',
    `print size preset (${PRINT_PRESET_IDS.join(', ')}); PNG in real pixels plus a real-unit SVG`
  )
  .option('--preset <preset>', 'alias for --size')
  .option('--dpi <dpi>', 'print pixels per inch (default 300; requires --size)', positiveInt)
  .option('--bleed', 'extend the background 0.125 in past trim (requires --size)')
  .option('--crop-marks', 'draw crop marks outside trim (requires --size)')
  .addOption(
    new Option('-f, --format <format>', 'print export files to write')
      .choices(['png', 'svg', 'both'])
      .default('png')
  )
  .action(
    (
      rollId: string,
      options: {
        out: string;
        width?: number;
        plot?: boolean;
        size?: string;
        preset?: string;
        dpi?: number;
        bleed?: boolean;
        cropMarks?: boolean;
        format: 'png' | 'svg' | 'both';
      }
    ) => {
      const sizeId = options.size ?? options.preset;
      if (options.plot && (sizeId || options.width !== undefined)) {
        throw new Error('--plot is mutually exclusive with --size and --width.');
      }
      if (options.size && options.preset && options.size !== options.preset) {
        throw new Error('--size and --preset are aliases; pass only one value.');
      }
      if (sizeId && options.width !== undefined) {
        throw new Error('--size and --width are mutually exclusive; pass one of them.');
      }
      if (!sizeId && (options.dpi !== undefined || options.bleed || options.cropMarks)) {
        throw new Error('--dpi, --bleed, and --crop-marks require --size.');
      }

      const stored = db().getRollPng(rollId);
      const { roll } = stored;
      const outDir = resolve(options.out);
      mkdirSync(outDir, { recursive: true });

      if (options.plot) {
        const storedScene = db().getRollScene(rollId);
        let scene = storedScene;
        if (!scene) {
          const { recipe } = db().getRevision(roll.recipe, roll.revision);
          scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
            rollId,
            width: recipe.canvas.width,
            recoveryHint: 'Drop --plot for the stored PNG.'
          });
        }
        const path = resolve(outDir, `${roll.recipe}-r${roll.revision}-${roll.seed}.plot.svg`);
        writeFileSync(path, renderPlotSvg(scene));
        print({ ...roll, path, plot: true });
        return;
      }

      if (sizeId) {
        const size = resolvePrintSize(sizeId, {
          dpi: options.dpi ?? 300,
          bleed: options.bleed === true,
          cropMarks: options.cropMarks === true
        });
        const { recipe } = db().getRevision(roll.recipe, roll.revision);
        const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
          rollId,
          width: size.widthPx,
          recoveryHint: CLI_RERENDER_RECOVERY_HINT
        });
        const base = `${roll.recipe}-r${roll.revision}-${roll.seed}-${size.preset.id}-${size.dpi}dpi`;
        const pngPath = resolve(outDir, `${base}.png`);
        const svgPath = resolve(outDir, `${base}.svg`);
        if (options.format !== 'svg') {
          const png = renderPng(renderPrintSvg(scene, size, { unit: 'pixel' }));
          writeFileSync(pngPath, png);
        }
        if (options.format !== 'png') {
          writeFileSync(svgPath, renderPrintSvg(scene, size));
        }
        print({
          ...roll,
          path: options.format === 'svg' ? svgPath : pngPath,
          ...(options.format === 'both' ? { svgPath } : {}),
          width: size.widthPx,
          height: size.heightPx,
          printSize: size.preset.id,
          dpi: size.dpi,
          bleed: size.bleed,
          cropMarks: size.cropMarks,
          physicalWidth: size.width,
          physicalHeight: size.height
        });
        return;
      }

      let png = stored.png;
      if (options.width !== undefined && options.width !== roll.pngWidth) {
        const { recipe } = db().getRevision(roll.recipe, roll.revision);
        png = renderPng(
          renderSvg(
            generatePinned(recipe, roll.seed, roll.engineVersion, {
              rollId,
              width: options.width,
              recoveryHint: CLI_RERENDER_RECOVERY_HINT
            })
          ),
          { width: options.width }
        );
      }
      const width = options.width ?? roll.pngWidth;
      const path = resolve(outDir, `${roll.recipe}-r${roll.revision}-${roll.seed}-${width}.png`);
      writeFileSync(path, png);

      let svgPath: string | undefined;
      if (options.format !== 'png') {
        const { recipe } = db().getRevision(roll.recipe, roll.revision);
        const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
          rollId,
          width,
          recoveryHint: CLI_RERENDER_RECOVERY_HINT
        });
        const svg = svgAtWidth(renderSvg(scene), options.width, recipe.canvas.width, recipe.canvas.height);
        svgPath = resolve(outDir, `${roll.recipe}-r${roll.revision}-${roll.seed}-${width}.svg`);
        writeFileSync(svgPath, svg);
      }

      print({
        ...roll,
        path: options.format === 'svg' && svgPath ? svgPath : path,
        ...(svgPath ? { svgPath } : {}),
        width
      });
    }
  );

function paletteColorsArg(value: string): string[] {
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) throw new InvalidArgumentError('expected a comma-separated #rrggbb list');
  return parts;
}

program
  .command('palettes')
  .description('list saved named palettes, one JSON line each')
  .action(() => {
    for (const palette of db().savedDesigns.listPalettes()) print(palette);
  });

program
  .command('palette')
  .description('print one saved named palette as JSON')
  .argument('<name>', 'palette name or id')
  .action((name: string) => print(db().savedDesigns.getPalette(name)));

program
  .command('save-palette')
  .description('create or overwrite a named palette (propagates live-linked recipe layers)')
  .argument('<name>', 'palette name')
  .option('--colors <list>', 'comma-separated #rrggbb colors', paletteColorsArg)
  .option('--from <recipe>', 'copy colors from a stored recipe layer instead of --colors')
  .option('--layer <n>', 'layer index when using --from (default: 0)', layerIndex, 0)
  .action((name: string, options: { colors?: string[]; from?: string; layer: number }) => {
    let colors = options.colors;
    if (options.from) {
      const stored = db().getRevision(options.from);
      const recipe = stored.json as { layers?: { designs?: { palette?: string[] } }[] };
      const layer = recipe.layers?.[options.layer];
      const fromColors = layer?.designs?.palette;
      if (!Array.isArray(fromColors) || fromColors.length === 0) {
        throw new Error(`recipe "${stored.name}" layer ${options.layer} has no palette colors`);
      }
      colors = fromColors;
    }
    if (!colors) throw new Error('pass --colors or --from <recipe>');
    const saved = db().savedDesigns.savePalette({ name, colors });
    print({
      ...saved.palette,
      created: saved.created,
      propagated: saved.propagated.map((row) => ({
        recipe: row.recipe,
        layerIndex: row.layerIndex,
        revision: row.revision,
        created: row.created
      }))
    });
  });

program
  .command('rename-palette')
  .description('rename a saved named palette')
  .argument('<name>', 'current palette name or id')
  .argument('<newName>', 'new palette name')
  .action((name: string, newName: string) => print(db().savedDesigns.renamePalette(name, newName)));

program
  .command('delete-palette')
  .description('delete a saved named palette and its live links (recipes keep snapshotted colors)')
  .argument('<name>', 'palette name or id')
  .action((name: string) => {
    db().savedDesigns.deletePalette(name);
    print({ deleted: true, name });
  });

program
  .command('apply-palette')
  .description(
    'copy a named palette into a stored recipe layer (default: unlinked copy; --link keeps a live reference)'
  )
  .argument('<palette>', 'palette name or id')
  .argument('<recipe>', 'stored recipe name or id')
  .option('--layer <n>', 'layer index (default: 0)', layerIndex, 0)
  .option('--link', 'keep a live link so later palette edits update this layer')
  .action((palette: string, recipe: string, options: { layer: number; link?: boolean }) => {
    print(
      db().savedDesigns.applyPalette({
        palette,
        recipe,
        layerIndex: options.layer,
        mode: options.link ? 'link' : 'copy'
      })
    );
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
