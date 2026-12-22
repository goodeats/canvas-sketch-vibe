import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

interface Diagnostic {
  severity: string;
  category: string;
  message: string;
  location: { path: string; start: { line: number; column: number } };
}

function warnings(cwd: string) {
  const output = execFileSync(
    resolve('node_modules/.bin/biome'),
    ['ci', '--colors=off', '--reporter=json', '--max-diagnostics=none', '.'],
    { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
  );
  const report = JSON.parse(output);
  const result = (report.diagnostics as Diagnostic[]).filter((d) => d.severity === 'warning');
  if (result.length !== report.summary.warnings || report.summary.diagnosticsNotPrinted) {
    throw new Error('Incomplete Biome warning report');
  }
  return result;
}

function baseline(base: string) {
  const dir = mkdtempSync(join(tmpdir(), 'lint-warnings-'));
  try {
    const archive = execFileSync('git', ['archive', base], { maxBuffer: 512 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive });
    return warnings(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function hunks(base: string, path: string) {
  const diff = execFileSync('git', ['diff', '--no-ext-diff', '--no-color', '-U0', base, '--', path], {
    encoding: 'utf8'
  });
  return Array.from(
    diff.matchAll(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm),
    ([, removed, start, added]) => ({
      removed: Number(removed ?? 1),
      start: Number(start),
      added: Number(added ?? 1)
    })
  );
}

// Changed lines have no safe match. A deletion's +N,0 means the gap after line N.
function originalLine(line: number, changes: ReturnType<typeof hunks>) {
  let original = line;
  for (const { start, removed, added } of changes) {
    if (line < start || (!added && line === start)) break;
    if (line < start + added) return undefined;
    original += removed - added;
  }
  return original;
}

const base = execFileSync(
  'git',
  ['rev-parse', '--verify', '--end-of-options', `${process.argv[2] ?? 'origin/dev'}^{commit}`],
  { encoding: 'utf8' }
).trim();
const before = baseline(base);
const after = warnings('.');
const remaining = [...before];
const changes = new Map<string, ReturnType<typeof hunks>>();
const introduced = after.filter(({ category, message, location: { path, start } }) => {
  if (!before.some((d) => d.location.path === path)) return true;
  const edits = changes.get(path) ?? hunks(base, path);
  changes.set(path, edits);
  const line = originalLine(start.line, edits);
  const index = remaining.findIndex(
    (d) =>
      d.category === category &&
      d.message === message &&
      d.location.path === path &&
      d.location.start.line === line &&
      d.location.start.column === start.column
  );
  if (index < 0) return true;
  remaining.splice(index, 1);
  return false;
});

console.log(`Advisory warnings relative to ${base}: base / current / new`);
for (const rule of [...new Set([...before, ...after].map((d) => d.category))].sort()) {
  console.log(
    rule,
    ...[before, after, introduced].map((list) => list.filter((d) => d.category === rule).length)
  );
}
console.log('Total', before.length, after.length, introduced.length);
for (const {
  category,
  message,
  location: { path, start }
} of introduced) {
  console.log(`${path}:${start.line}:${start.column} ${category} ${message}`);
}
