import type { Command } from 'commander';
import { layerIndex, paletteColorsArg, print } from './helpers.js';
import type { GetStore } from './types.js';

export function registerPaletteCommands(program: Command, db: GetStore): void {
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
}
