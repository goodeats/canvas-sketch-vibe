import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import { positiveInt, print } from './helpers.js';
import type { GetStore } from './types.js';

export function registerExportCommand(program: Command, db: GetStore): void {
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
}
