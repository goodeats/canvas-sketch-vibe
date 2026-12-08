import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Command, InvalidArgumentError, Option } from 'commander';
import {
  CLI_RERENDER_RECOVERY_HINT,
  ExportWidthError,
  PRINT_PRESET_IDS,
  parseExportPixelWidth
} from '../index.js';
import { exportRoll } from '../png.js';
import { positiveInt, print } from './helpers.js';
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

export function registerExportRollCommand(program: Command, db: GetStore): void {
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
      exportWidthArg
    )
    .option('--plot', 'write a plotter SVG (outlines grouped by ink colour) instead of the PNG')
    .option(
      '-s, --size <size>',
      `print size preset (${PRINT_PRESET_IDS.join(', ')}) or custom WxH such as 8.5x11 or 210x297mm; PNG in real pixels plus a real-unit SVG`
    )
    .option('--preset <size>', 'alias for --size')
    .addOption(
      new Option('--units <units>', 'units for a custom --size that does not name one').choices(['in', 'mm'])
    )
    .addOption(
      new Option('--orientation <orientation>', 'swap the trim to landscape or keep portrait').choices([
        'portrait',
        'landscape'
      ])
    )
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
          units?: 'in' | 'mm';
          orientation?: 'portrait' | 'landscape';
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
        if (
          !sizeId &&
          (options.dpi !== undefined ||
            options.bleed ||
            options.cropMarks ||
            options.units !== undefined ||
            options.orientation !== undefined)
        ) {
          throw new Error('--dpi, --bleed, --crop-marks, --units, and --orientation require --size.');
        }

        const stored = db().getRollPng(rollId);
        const { roll } = stored;
        const { recipe } = db().getRevision(roll.recipe, roll.revision);
        const outDir = resolve(options.out);
        mkdirSync(outDir, { recursive: true });

        const storedScene = options.plot ? db().getRollScene(rollId) : undefined;
        const artifacts = exportRoll({
          canvasWidth: recipe.canvas.width,
          canvasHeight: recipe.canvas.height,
          scene: storedScene ?? undefined,
          recipe,
          seed: roll.seed,
          engineVersion: roll.engineVersion,
          rollId: roll.id,
          recoveryHint: options.plot ? 'Drop --plot for the stored PNG.' : CLI_RERENDER_RECOVERY_HINT,
          storedPng: stored.png,
          storedPngWidth: roll.pngWidth,
          width: options.width,
          print: sizeId,
          printOptions: sizeId
            ? {
                dpi: options.dpi,
                bleed: options.bleed === true,
                cropMarks: options.cropMarks === true,
                units: options.units,
                orientation: options.orientation
              }
            : undefined,
          plot: options.plot === true,
          format: options.format
        });

        const base = `${roll.recipe}-r${roll.revision}-${roll.seed}`;
        let path: string | undefined;
        let svgPath: string | undefined;
        let widthPx: number | undefined;
        let heightPx: number | undefined;
        let printMeta: (typeof artifacts)[number]['print'];

        for (const artifact of artifacts) {
          widthPx = artifact.widthPx;
          heightPx = artifact.heightPx;
          printMeta = artifact.print;
          if (artifact.kind === 'plot-svg') {
            path = resolve(outDir, `${base}.plot.svg`);
            writeFileSync(path, artifact.data);
            continue;
          }
          if (artifact.print) {
            const printBase = `${base}-${artifact.print.id}-${artifact.print.dpi}dpi`;
            if (artifact.kind === 'png') {
              path = resolve(outDir, `${printBase}.png`);
              writeFileSync(path, artifact.data);
            } else {
              svgPath = resolve(outDir, `${printBase}.svg`);
              writeFileSync(svgPath, artifact.data);
              if (options.format === 'svg') path = svgPath;
            }
            continue;
          }
          if (artifact.kind === 'png') {
            path = resolve(outDir, `${base}-${artifact.widthPx}.png`);
            writeFileSync(path, artifact.data);
          } else {
            svgPath = resolve(outDir, `${base}-${artifact.widthPx}.svg`);
            writeFileSync(svgPath, artifact.data);
            if (options.format === 'svg') path = svgPath;
          }
        }

        if (options.plot) {
          print({ ...roll, path, plot: true });
          return;
        }

        if (printMeta) {
          print({
            ...roll,
            path: options.format === 'svg' ? svgPath : path,
            ...(options.format === 'both' && svgPath ? { svgPath } : {}),
            width: widthPx,
            height: heightPx,
            printSize: printMeta.id,
            orientation: printMeta.orientation,
            dpi: printMeta.dpi,
            bleed: printMeta.bleed,
            cropMarks: printMeta.cropMarks,
            physicalWidth: printMeta.width,
            physicalHeight: printMeta.height
          });
          return;
        }

        print({
          ...roll,
          path: options.format === 'svg' && svgPath ? svgPath : path,
          ...(svgPath ? { svgPath } : {}),
          width: widthPx
        });
      }
    );
}
