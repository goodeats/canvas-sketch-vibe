#!/usr/bin/env node
// Decides whether a package-lock.json change is safe for the Dependabot automerge workflow
// (.github/workflows/dependabot-automerge.yml): every package that changed version must stay inside
// its semver-compatible range. Reads the lockfiles themselves instead of Dependabot's metadata
// because security updates and transitive-only bumps carry no `update-type`.
//
//   tsx scripts/classify-lockfile-update.ts <base-lock.json> <head-lock.json>
//
// Exit 0: patch/minor only. Exit 1: a breaking bump (or an unreadable lockfile).

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '');
  return match ? { major: Number(match[1]), minor: Number(match[2]) } : null;
}

// Below 1.0.0 a minor bump may break (0.2 -> 0.3), so it counts as breaking.
function isBreaking(from, to) {
  const a = parseVersion(from);
  const b = parseVersion(to);
  if (!a || !b) return true;
  if (a.major !== b.major) return true;
  return a.major === 0 && a.minor !== b.minor;
}

export function classifyLockfileUpdate(baseLock, headLock) {
  const base = baseLock.packages ?? {};
  const head = headLock.packages ?? {};
  const changes = [];
  const breaking = [];

  for (const [path, entry] of Object.entries(head) as [string, { version?: string }][]) {
    const before = base[path] as { version?: string } | undefined;
    if (path === '' || !before || before.version === entry.version) continue;
    const change = { path, from: before.version, to: entry.version };
    changes.push(change);
    if (isBreaking(before.version, entry.version)) breaking.push(change);
  }

  return { safe: changes.length > 0 && breaking.length === 0, changes, breaking };
}

function flagValue(flag: string): string | null {
  const index = process.argv.indexOf(flag);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`${flag} needs a file path`);
    process.exit(2);
  }
  return value;
}

function main() {
  const jsonOut = flagValue('--json-out');
  const positionals = process.argv.slice(2).filter((arg, i, all) => {
    if (arg === '--json-out') return false;
    if (i > 0 && all[i - 1] === '--json-out') return false;
    return true;
  });
  const [basePath, headPath] = positionals;
  if (!basePath || !headPath) {
    console.error('usage: classify-lockfile-update.ts <base-lock.json> <head-lock.json> [--json-out <file>]');
    process.exit(2);
  }
  const result = classifyLockfileUpdate(
    JSON.parse(readFileSync(basePath, 'utf8')),
    JSON.parse(readFileSync(headPath, 'utf8'))
  );
  console.log(`${result.changes.length} package version(s) changed, ${result.breaking.length} breaking`);
  for (const { path, from, to } of result.breaking) console.log(`  breaking: ${path} ${from} -> ${to}`);
  if (result.changes.length === 0) console.log('  no version changes: nothing to merge safely');
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(result)}\n`);
  process.exit(result.safe ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
