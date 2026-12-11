import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { Command } from 'commander';
import { InvalidArgumentError } from 'commander';
import {
  type SketchImportResult,
  type SketchImportWarning,
  sketchDocumentToRecipe
} from '../import/sketch-document-to-recipe.js';
import { print, readJson } from './helpers.js';
import type { GetStore } from './types.js';

interface ImportOptions {
  save?: boolean;
  outDir?: string;
  name?: string;
}

function collectJsonFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...collectJsonFiles(full));
    } else if (stat.isFile() && entry.endsWith('.json')) {
      files.push(full);
    }
  }
  return files;
}

function writeRecipe(dir: string, file: string, result: Extract<SketchImportResult, { ok: true }>): string {
  mkdirSync(dir, { recursive: true });
  const target = join(dir, `${basename(file, '.json')}.recipe.json`);
  writeFileSync(target, `${JSON.stringify(result.recipe, null, 2)}\n`);
  return target;
}

function warningSummary(all: SketchImportWarning[]): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const warning of all) {
    summary[warning.code] = (summary[warning.code] ?? 0) + 1;
  }
  return summary;
}

export function registerImportCommand(program: Command, db: GetStore): void {
  program
    .command('import')
    .description('import legacy sketches/*.json as triangle-core recipes')
    .argument('<path>', 'a sketch JSON file or a directory (recursive, *.json only)')
    .option('--save', 'save each imported recipe through the same path as `triangle save`')
    .option('--out-dir <dir>', 'write <file-name>.recipe.json per imported sketch')
    .option('--name <name>', 'stored/printed name (single file only)')
    .action((input: string, options: ImportOptions) => {
      if (!existsSync(input)) {
        throw new InvalidArgumentError(`cannot read ${input}`);
      }

      const stat = statSync(input);
      if (stat.isFile()) {
        importFile(input, options, db);
        return;
      }
      if (!stat.isDirectory()) {
        throw new InvalidArgumentError(`${input} is neither a file nor a directory`);
      }
      if (options.name !== undefined) {
        throw new InvalidArgumentError('--name only works with a single file');
      }
      importDirectory(input, options, db);
    });
}

function importFile(file: string, options: ImportOptions, db: GetStore): void {
  const json = readJson(file);
  const result = sketchDocumentToRecipe(json);
  const fallbackName = basename(file, '.json');
  const name = options.name ?? (result.ok ? result.recipe.name : undefined) ?? fallbackName;

  if (result.ok) {
    if (options.save) db().saveRecipe(result.recipe, { name });
    if (options.outDir) writeRecipe(options.outDir, file, result);
  }

  if (!result.ok) {
    print({ file, ok: false, name, reason: result.reason, warnings: result.warnings });
    return;
  }

  const output: Record<string, unknown> = { file, ok: true, name, warnings: result.warnings };
  if (!options.outDir) output.recipe = result.recipe;
  print(output);
}

function importDirectory(dir: string, options: ImportOptions, db: GetStore): void {
  const files = collectJsonFiles(dir);
  if (files.length === 0) {
    console.error(`no JSON files found in ${dir}`);
    process.exitCode = 1;
    return;
  }

  const sketches: Array<Record<string, unknown>> = [];
  const allWarnings: SketchImportWarning[] = [];
  let imported = 0;
  let skipped = 0;
  let failed = 0;

  for (const file of files) {
    const shown = relative(dir, file) || basename(file);
    const fallbackName = basename(file, '.json');
    let json: unknown;
    try {
      json = readJson(file);
    } catch (error) {
      failed += 1;
      sketches.push({
        file: shown,
        status: 'failed',
        name: fallbackName,
        warnings: [],
        reason: (error as Error).message
      });
      continue;
    }

    const result = sketchDocumentToRecipe(json);
    allWarnings.push(...result.warnings);
    const name = result.ok ? (result.recipe.name ?? fallbackName) : fallbackName;

    if (result.ok) {
      imported += 1;
      if (options.save) db().saveRecipe(result.recipe, { name });
      if (options.outDir) writeRecipe(options.outDir, file, result);
      sketches.push({ file: shown, status: 'imported', name, warnings: result.warnings });
    } else {
      skipped += 1;
      sketches.push({
        file: shown,
        status: 'skipped',
        name,
        warnings: result.warnings,
        reason: result.reason
      });
    }
  }

  print({
    total: files.length,
    imported,
    skipped,
    failed,
    sketches,
    warningSummary: warningSummary(allWarnings)
  });
}
