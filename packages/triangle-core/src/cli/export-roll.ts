import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Command, Option } from 'commander';
import {
  CLI_RERENDER_RECOVERY_HINT,
  generatePinned,
  PRINT_PRESET_IDS,
  renderPlotSvg,
  renderPrintSvg,
  renderSvg,
  resolvePrintSize
} from '../index.js';
import { renderPng } from '../render/render-png.js';
import { positiveInt, print, svgAtWidth } from './helpers.js';
import type { GetStore } from './types.js';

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
      positiveInt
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
            cropMarks: options.cropMarks === true,
            units: options.units,
            orientation: options.orientation
          });
          const { recipe } = db().getRevision(roll.recipe, roll.revision);
          const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
            rollId,
            width: size.widthPx,
            recoveryHint: CLI_RERENDER_RECOVERY_HINT
          });
          const base = `${roll.recipe}-r${roll.revision}-${roll.seed}-${size.id}-${size.dpi}dpi`;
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
            printSize: size.id,
            orientation: size.orientation,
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
}
