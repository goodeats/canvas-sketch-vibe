import { basename } from 'node:path';
import type { Command } from 'commander';
import { parseRecipe } from '../index.js';
import { print, readJson } from './helpers.js';
import type { GetStore } from './types.js';

export function registerSaveCommand(program: Command, db: GetStore): void {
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
}
