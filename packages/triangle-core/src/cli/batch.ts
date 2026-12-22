import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Command } from 'commander';
import { parseBatchSpec, runBatch } from '../batch/index.js';
import { planBatch, previewBatch, renderBatch } from '../batch/run-batch.js';
import { buildContactSheet } from '../sweep/sweep.js';
import { positiveInt, print, readJson } from './helpers.js';
import type { GetStore } from './types.js';

export function registerBatchCommand(program: Command, db: GetStore) {
  program
    .command('batch')
    .description('Explore recipe variations from one JSON spec')
    .argument('<spec>', 'JSON file or - for stdin')
    .option('--name <name>')
    .option('--max <count>', 'variant limit', positiveInt)
    .option('--dry-run', 'validate without rendering')
    .option('--ephemeral', 'write PNGs and a contact sheet only')
    .action(
      async (
        file: string,
        options: { name?: string; max?: number; dryRun?: boolean; ephemeral?: boolean }
      ) => {
        const raw: unknown = file === '-' ? JSON.parse(readFileSync(0, 'utf8')) : readJson(file);
        const spec = parseBatchSpec(
          raw && typeof raw === 'object'
            ? {
                ...raw,
                ...(options.name !== undefined ? { name: options.name } : {}),
                ...(options.max !== undefined ? { max: options.max } : {})
              }
            : raw
        );
        if (options.dryRun) return print(await previewBatch(planBatch(spec, db)));
        if (!options.ephemeral) return print(await runBatch(db(), spec, { source: 'cli' }));
        const plan = planBatch(spec, db);
        const directory = mkdtempSync(resolve('batch-'));
        const frames: { value: string; svg: string }[] = [];
        let canvas = { width: 320, height: 320 };
        const { count } = await renderBatch(plan, ({ index, svg, png, recipe, paramDiff }) => {
          const label = String(index).padStart(4, '0');
          writeFileSync(join(directory, `${label}.png`), png);
          if (!frames.length) canvas = recipe.canvas;
          frames.push({ value: [label, ...paramDiff.map((d) => String(d.value))].join(' '), svg });
        });
        if (count) {
          const sheet = buildContactSheet(frames, canvas, {
            columns: Math.ceil(Math.sqrt(count)),
            thumbnailWidth: Math.min(320, Math.floor(3200 / Math.sqrt(count)))
          });
          writeFileSync(join(directory, sheet.file), sheet.png);
        }
        print({ directory, count });
      }
    );
}
