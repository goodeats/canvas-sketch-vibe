#!/usr/bin/env node
// Decide whether a PR diff is operator-docs-only (safe to skip full verify+build).
// In-app docs (`docs/web`, `docs/guides`) and glossary/recipes stay in CI.
//
//   BASE_REF=origin/dev node scripts/ci-docs-only.mjs
//   node scripts/ci-docs-only.mjs --files path1 path2
//
// Prints `docs_only=true|false` and exits 0.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Operator / plan docs that are not inlined by Vite and are not glossary/recipe goldens. */
export const OPERATOR_DOCS_PREFIXES = [
  'docs/plans/',
  'docs/agent-access.md',
  'docs/agent-build.md',
  'docs/ops-sentry.md',
  'docs/shipping.md',
  'docs/tech-decisions.md',
  'docs/user-guide.md',
  'docs/registry.md',
  'docs/reference-inspiration.md'
];

/**
 * @param {string} path
 * @returns {boolean}
 */
export function isOperatorDocsPath(path) {
  const normalized = path.replace(/^\.\//, '');
  return OPERATOR_DOCS_PREFIXES.some(
    (prefix) =>
      normalized === prefix.replace(/\/$/, '') ||
      normalized.startsWith(prefix) ||
      (prefix.endsWith('.md') && normalized === prefix)
  );
}

/**
 * @param {string[]} files
 * @returns {boolean}
 */
export function isDocsOnlyChange(files) {
  if (!Array.isArray(files) || files.length === 0) return false;
  return files.every(isOperatorDocsPath);
}

/**
 * @param {string} baseRef
 * @returns {string[]}
 */
export function changedFilesAgainst(baseRef) {
  const out = execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`], {
    encoding: 'utf8'
  });
  return out
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function main() {
  const filesFlag = process.argv.indexOf('--files');
  let files;
  if (filesFlag !== -1) {
    files = process.argv.slice(filesFlag + 1);
  } else {
    const base = process.env.BASE_REF;
    if (!base) {
      process.stdout.write('docs_only=false\nreason=missing BASE_REF\n');
      return;
    }
    files = changedFilesAgainst(base);
  }
  const docsOnly = isDocsOnlyChange(files);
  process.stdout.write(`docs_only=${docsOnly ? 'true' : 'false'}\nfiles=${files.length}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`::warning::ci-docs-only failed: ${error instanceof Error ? error.message : error}`);
    process.stdout.write('docs_only=false\nreason=error; running verify\n');
  }
}
