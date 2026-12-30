import { Command } from 'commander';
import { type AppStore, openAppStore } from '../../../server/persistence/index.js';
import { registerBatchCommand } from './cli/batch.js';
import { registerDraftCommands } from './cli/draft.js';
import { registerEncodeCommand } from './cli/encode.js';
import { registerEnginesCommand } from './cli/engines.js';
import { registerExportCommand } from './cli/export.js';
import { registerExportRollCommand } from './cli/export-roll.js';
import { registerImportCommand } from './cli/import.js';
import { registerLoopCommand } from './cli/loop.js';
import { registerPaletteCommands } from './cli/palette.js';
import { registerRecipesCommand } from './cli/recipes.js';
import { registerRollCommand } from './cli/roll.js';
import { registerRollsCommand, registerStarCommands } from './cli/rolls.js';
import { registerSaveCommand } from './cli/save.js';
import { registerSequenceCommand } from './cli/sequence.js';
import { registerSweepCommand } from './cli/sweep.js';
import type { GetStore } from './cli/types.js';
import { registerUpgradeCommand, registerUpgradeRollCommand } from './cli/upgrade.js';
import { registerValidateCommand } from './cli/validate.js';
import { ENGINE_VERSION, RecipeError } from './index.js';
import { DEFAULT_DB_PATH } from './store/index.js';

process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const program = new Command()
  .name('triangle')
  .description('Headless triangle recipe engine')
  .version(ENGINE_VERSION)
  .option('--db <path>', `SQLite file (default: $ART_DB_PATH or ${DEFAULT_DB_PATH})`);

let store: AppStore | undefined;
const db: GetStore = () => {
  store ??= openAppStore(program.opts<{ db?: string }>().db);
  return store;
};

registerDraftCommands(program);
registerValidateCommand(program);
registerEnginesCommand(program);
registerImportCommand(program, db);
registerSaveCommand(program, db);
registerRollCommand(program, db);
registerSequenceCommand(program);
registerLoopCommand(program);
registerBatchCommand(program, db);
registerSweepCommand(program, db);
registerEncodeCommand(program);
registerRecipesCommand(program, db);
registerRollsCommand(program, db);
registerStarCommands(program, db);
registerExportCommand(program, db);
registerUpgradeCommand(program, db);
registerUpgradeRollCommand(program, db);
registerExportRollCommand(program, db);
registerPaletteCommands(program, db);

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
