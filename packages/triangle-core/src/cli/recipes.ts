import type { Command } from 'commander';
import { print } from './helpers.js';
import type { GetStore } from './types.js';

export function registerRecipesCommand(program: Command, db: GetStore): void {
  program
    .command('recipes')
    .description('list stored recipes, one JSON line each')
    .action(() => {
      for (const recipe of db().listRecipes()) print(recipe);
    });
}
