#!/usr/bin/env node
// Reproducible duplication snapshot for maintained TypeScript/TSX (PAT-349).
// Uses a pinned jscpd release through npx; adds no package dependency and no CI check.
// Usage: npx tsx scripts/duplication-report.ts

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const ROOTS = ['src', 'shared', 'server', 'packages', 'app', 'scripts', 'e2e'];
const JSCPD_VERSION = '4.0.5';
const TOP_CLONES = 15;

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'storybook-static',
  '.react-router',
  'playwright-report',
  'test-results'
]);

const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;

interface Clone {
  lines: number;
  firstFile: { name: string; start: number };
  secondFile: { name: string; start: number };
}

interface Outcome {
  duplicatedLines: number;
  duplicatedTokens: number;
  lines: number;
  clones: number;
  sources: number;
  percentage: number;
  percentageTokens: number;
}

interface JscpdReport {
  duplicates: Clone[];
  statistics: { total: Outcome };
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      out.push(...walk(join(dir, entry.name)));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

function classify(files: string[]): { main: string[]; tests: string[] } {
  const main: string[] = [];
  const tests: string[] = [];
  for (const file of files) {
    const rel = relative(process.cwd(), file).split(sep).join('/');
    const parts = rel.split('/');
    if (parts.includes('fixtures') || parts.includes('__goldens__') || parts.includes('__snapshots__')) {
      continue;
    }
    if (rel.startsWith('packages/triangle-core/src/engines/')) continue;
    if (rel.endsWith('.d.ts') || parts.at(-1) === 'fixtures.ts') continue;
    if (TEST_FILE.test(rel) || parts.includes('test') || parts.includes('__tests__') || parts[0] === 'e2e') {
      tests.push(rel);
    } else {
      main.push(rel);
    }
  }
  return { main: main.sort(), tests: tests.sort() };
}

function runJscpd(label: string, files: string[]): JscpdReport {
  const work = mkdtempSync(join(tmpdir(), `duplication-${label}-`));
  const output = join(work, 'report');
  const configPath = join(work, 'jscpd.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      minLines: 5,
      minTokens: 50,
      maxLines: 100_000,
      maxSize: '10mb',
      format: ['typescript'],
      formatsExts: { typescript: ['ts', 'tsx'] },
      ignore: ['**/__goldens__/**', '**/__snapshots__/**', '**/fixtures/**', '**/*.d.ts'],
      reporters: ['json'],
      output,
      absolute: false
    })
  );
  try {
    const result = spawnSync('npx', ['--yes', `jscpd@${JSCPD_VERSION}`, '--config', configPath, ...files], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024
    });
    if (result.status !== 0) {
      throw new Error(`jscpd ${label} failed:\n${result.stdout}\n${result.stderr}`);
    }
    return JSON.parse(readFileSync(join(output, 'jscpd-report.json'), 'utf8')) as JscpdReport;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function printReport(label: string, report: JscpdReport): void {
  const total = report.statistics.total;
  console.log(
    `${label}: ${total.sources} files, ${total.lines} lines, ${total.clones} clones, ` +
      `${total.duplicatedLines} duplicated lines (${total.percentage}%), ` +
      `${total.duplicatedTokens} duplicated tokens (${total.percentageTokens}%)`
  );
  const top = [...report.duplicates]
    .sort(
      (a, b) =>
        b.lines - a.lines ||
        a.firstFile.name.localeCompare(b.firstFile.name) ||
        a.firstFile.start - b.firstFile.start ||
        a.secondFile.name.localeCompare(b.secondFile.name) ||
        a.secondFile.start - b.secondFile.start
    )
    .slice(0, TOP_CLONES);
  for (const clone of top) {
    console.log(
      `  ${clone.lines} lines: ${clone.firstFile.name}:${clone.firstFile.start} <-> ` +
        `${clone.secondFile.name}:${clone.secondFile.start}`
    );
  }
}

const { main, tests } = classify(ROOTS.flatMap((root) => walk(root)));
console.log(`jscpd ${JSCPD_VERSION}, min 5 lines / 50 tokens (mild mode)`);
printReport('maintained source', runJscpd('main', main));
console.log('');
printReport('tests', runJscpd('tests', tests));
