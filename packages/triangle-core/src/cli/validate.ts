import type { Command } from 'commander';
import { validateRecipe } from '../index.js';
import { print, readJson } from './helpers.js';

export function registerValidateCommand(program: Command): void {
  program
    .command('validate')
    .description('check a recipe against the schema and the current engine item budget')
    .argument('<recipe>', 'recipe JSON file')
    .action((file: string) => {
      const { recipe, warnings } = validateRecipe(readJson(file));
      print({ ok: true, schemaVersion: recipe.schemaVersion, name: recipe.name ?? null, warnings });
    });
}
