import type { Command } from 'commander';
import { positiveInt, print } from './helpers.js';
import type { GetStore } from './types.js';

export function registerRollsCommand(program: Command, db: GetStore): void {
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
}

export function registerStarCommands(program: Command, db: GetStore): void {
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
}
