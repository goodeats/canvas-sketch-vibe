import type { Command } from 'commander';
import { assertReleasedEngine, ENGINE_VERSION, generate, renderSvg } from '../index.js';
import { renderPng } from '../render/render-png.js';
import { positiveInt, print } from './helpers.js';
import type { GetStore } from './types.js';

export function registerUpgradeCommand(program: Command, db: GetStore): void {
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
}

export function registerUpgradeRollCommand(program: Command, db: GetStore): void {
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
}
