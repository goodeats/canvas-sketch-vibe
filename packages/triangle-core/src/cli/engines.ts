import type { Command } from 'commander';
import { ENGINE_RELEASE_CATALOG } from '../engine-info.js';

export function registerEnginesCommand(program: Command): void {
  program
    .command('engines')
    .description('List released engine pins, dates, and capabilities')
    .option('--json', 'Print the engine release catalog as JSON')
    .action(({ json }: { json?: boolean }) => {
      if (json) {
        console.log(JSON.stringify(ENGINE_RELEASE_CATALOG));
        return;
      }
      for (const engine of [...ENGINE_RELEASE_CATALOG.releases].reverse()) {
        const latest = engine.version === ENGINE_RELEASE_CATALOG.latest ? ' (latest)' : '';
        console.log(`${engine.version}${latest} · ${engine.date} · ${engine.title}\n  ${engine.summary}`);
      }
    });
}
