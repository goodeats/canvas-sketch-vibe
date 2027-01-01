#!/usr/bin/env node
// Structural lint for rules that agents kept re-learning from prose.
// Each check prints the rule, the offending path, and how to fix it.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const sourceExtensions = /\.(ts|tsx|mts|css)$/;
const kebabFilename = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/;
// src/routes uses route-module names: `$.tsx`, `_index.tsx`, `_app.tsx`, `prompts.$promptId.tsx`.
const routeFilename =
  /^(\$|_index|_[a-z0-9]+(-[a-z0-9]+)*|[a-z0-9]+(-[a-z0-9]+)*)(\.(\$[A-Za-z0-9]+|_index|_[a-z0-9]+(-[a-z0-9]+)*|[a-z0-9]+(-[a-z0-9]+)*))*$/;

const namedRoots = ['src', 'shared', 'server', 'packages', 'app'];
const headlessRoots = ['shared', 'server', 'packages'];
const headlessForbiddenImports = [
  { pattern: /^three(\/|$)/, reason: 'Three.js is a renderer; keep it in src/features/preview' },
  { pattern: /^react(-dom)?(\/|$)/, reason: 'React is UI; headless code must run in Node' },
  { pattern: /^@\//, reason: '`@/` is the client alias; headless code cannot depend on src/' },
  { pattern: /^@features\//, reason: '`@features/` is client code; headless code cannot depend on it' }
];

/** Extensions allowed anywhere in the tracked tree (see docs/languages-and-file-types.md). */
const ALLOWED_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'mts',
  'css',
  'md',
  'mdc',
  'json',
  'jsonl',
  'yml',
  'yaml',
  'svg',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'heic',
  'heif',
  'ico',
  'sql',
  'html',
  'webmanifest',
  'toml',
  'example',
  'diff',
  'sha256',
  'onnx',
  'nvmrc',
  'gitignore',
  'dockerignore',
  'git-blame-ignore-revs'
]);

/**
 * Hand-written vanilla JS and shell are disallowed by default. Paths listed here
 * are the only exceptions — keep the reason next to each entry.
 */
const PATH_ALLOWLIST = new Map([
  ['.storybook/storybook.lock', 'Storybook automatically records CLI history here'],
  // Skip CUDA/GPU postinstall downloads; CPU prebuilds ship in the package (PAT-489).
  ['.npmrc', 'pins onnxruntime-node-install=skip for CI and Docker'],
  // Browsers load the service worker as a static JS URL; no TS build step for public/.
  ['public/sw.js', 'browser service worker must be served as JavaScript'],
  // Thin bash wrappers for Actions / Fly entrypoints (invoke the TypeScript scripts).
  ['scripts/agent-loop.sh', 'GitHub Actions entrypoint wrapping agent-loop.ts'],
  ['scripts/agent-bench.sh', 'GitHub Actions entrypoint wrapping agent-bench.ts'],
  ['scripts/dependabot-automerge.sh', 'Actions shell for Dependabot gate + gh merge'],
  ['scripts/dev-automerge.sh', 'Actions shell for labeled squash-merge into dev'],
  ['scripts/staging-smoke.sh', 'curl-based staging contract checks after deploy'],
  ['scripts/start-fly.sh', 'Fly process wrapper (Litestream + node --import tsx)']
]);

const EXTENSIONLESS_ALLOWLIST = new Map([
  ['Dockerfile', 'container build definition'],
  ['LICENSE', 'license text']
]);

const SKIP_DIR_NAMES = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'storybook-static',
  'data',
  'rolls',
  '.git',
  '.react-router'
]);

const failures: { rule: string; path: string; fix: string }[] = [];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (sourceExtensions.test(entry)) out.push(full);
  }
  return out;
}

function walkAllFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIR_NAMES.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkAllFiles(full));
    else out.push(full);
  }
  return out;
}

function stem(filename: string) {
  return filename.replace(sourceExtensions, '').replace(/\.d$/, '');
}

function extensionOf(fileName: string): string | null {
  if (fileName.startsWith('.') && !fileName.includes('.', 1)) {
    // ".nvmrc" style — treat the whole name after the dot as the extension.
    return fileName.slice(1).toLowerCase();
  }
  const match = /\.([A-Za-z0-9_-]+)$/.exec(fileName);
  return match ? match[1].toLowerCase() : null;
}

for (const top of namedRoots) {
  for (const file of walk(join(root, top))) {
    const rel = relative(root, file);
    const name = stem(rel.split(sep).pop());
    const isRoute = rel.startsWith(`src${sep}routes${sep}`) || rel.startsWith(`app${sep}routes${sep}`);
    if (!(isRoute ? routeFilename : kebabFilename).test(name)) {
      failures.push({
        rule: 'kebab-case filenames (.cursor/rules/file-naming.mdc)',
        path: rel,
        fix: 'rename the file to kebab-case and update imports; exports keep their PascalCase/camelCase names'
      });
    }
  }
}

const importSpecifier = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

for (const top of headlessRoots) {
  for (const file of walk(join(root, top))) {
    const rel = relative(root, file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(importSpecifier)) {
      const spec = match[1] ?? match[2];
      const hit = headlessForbiddenImports.find(({ pattern }) => pattern.test(spec));
      if (hit) {
        failures.push({
          rule: `headless boundary: ${top}/ must not import '${spec}'`,
          path: rel,
          fix: hit.reason
        });
      }
    }
  }
}

const unitTestFile = /\.test\.tsx?$/;

// One test runner repo-wide: Vitest (docs/tech-decisions.md T-09).
for (const top of namedRoots) {
  for (const file of walk(join(root, top))) {
    if (!unitTestFile.test(file)) continue;
    const rel = relative(root, file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(importSpecifier)) {
      const spec = match[1] ?? match[2];
      if (spec === 'node:test') {
        failures.push({
          rule: 'tests run on Vitest (`npm run test:unit` / `test:core`), not node:test',
          path: rel,
          fix: "import { describe, it, test } from 'vitest'; keep assert from 'node:assert/strict'"
        });
      }
    }
  }
}

// Hosted public host is traingles.com (intentional spelling). Agents kept writing the misspelling.
const wrongPublicHost = ['triangles', 'com'].join('.');
const skipWrongHost = new Set(['node_modules', 'dist', '.git']);
const textForHostCheck = /\.(md|example|yml|yaml|ts|tsx|json)$/;

function walkText(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (skipWrongHost.has(entry) || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkText(full));
    else if (textForHostCheck.test(entry) && entry !== 'package-lock.json') out.push(full);
  }
  return out;
}

for (const file of [
  ...walkText(join(root, 'docs')),
  ...walkText(join(root, '.github')),
  ...walkText(join(root, '.cursor/skills')),
  ...walkText(join(root, 'server')),
  ...walkText(join(root, 'e2e')),
  ...walkText(join(root, 'scripts')),
  join(root, '.env.example'),
  join(root, 'README.md'),
  join(root, 'AGENTS.md'),
  join(root, 'SECURITY.md'),
  join(root, 'CONTRIBUTING.md')
]) {
  if (!existsSync(file)) continue;
  const rel = relative(root, file);
  if (readFileSync(file, 'utf8').includes(wrongPublicHost)) {
    failures.push({
      rule: 'hosted public host is traingles.com (intentional spelling)',
      path: rel,
      fix: `use https://traingles.com and https://staging.traingles.com; never ${wrongPublicHost}`
    });
  }
}

const migrationsDir = join(root, 'packages', 'triangle-core', 'migrations');
const journalPath = join(migrationsDir, 'meta', '_journal.json');
if (existsSync(journalPath)) {
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  const entries = journal.entries ?? [];
  const tags = entries.map((entry) => entry.tag);
  const idxs = entries.map((entry) => entry.idx);
  const sqlFiles = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const expectedFiles = tags.map((tag) => `${tag}.sql`);
  if (idxs.join(',') !== entries.map((_, index) => index).join(',')) {
    failures.push({
      rule: 'Drizzle journal idx must be unique and sequential from 0 (two PRs must not share 0002)',
      path: relative(root, journalPath),
      fix: 'after merging origin/dev, rename the later migration to the next index and rebuild meta/ snapshots so both survive'
    });
  }
  if (new Set(tags).size !== tags.length) {
    failures.push({
      rule: 'Drizzle journal tags must be unique',
      path: relative(root, journalPath),
      fix: 'rename the colliding migration tag (and its .sql file) to the next 000N_* name'
    });
  }
  if (sqlFiles.join(',') !== expectedFiles.join(',')) {
    failures.push({
      rule: 'each journal tag must have exactly one matching migrations/*.sql file',
      path: relative(root, migrationsDir),
      fix: `journal tags: ${tags.join(', ') || '(none)'}; sql files: ${sqlFiles.join(', ') || '(none)'}`
    });
  }
}

const frozenEngine = join(root, 'packages', 'triangle-core', 'src', 'engines');
if (existsSync(frozenEngine)) {
  const liveImports = ['../random.js', '../render/render-svg.js', '../render/render-png.js'];
  const engineFiles = readdirSync(frozenEngine);
  const frozen = engineFiles.filter((name) => /^(v|rng-v|svg-v)\d+-\d+-\d+\.ts$/.test(name));
  for (const file of frozen) {
    const source = readFileSync(join(frozenEngine, file), 'utf8');
    for (const spec of liveImports) {
      if (source.includes(spec)) {
        failures.push({
          rule: 'frozen engines, RNG, and SVG files must not import live random/render modules',
          path: relative(root, join(frozenEngine, file)),
          fix: 'keep stream construction in rng-vX-Y-Z.ts and SVG in svg-vX-Y-Z.ts; do not import src/random.ts or src/render/'
        });
      }
    }
  }
  for (const file of engineFiles.filter((name) => /^v\d+-\d+-\d+\.ts$/.test(name))) {
    const version = file.replace(/\.ts$/, '');
    for (const prefix of ['rng-', 'svg-']) {
      const companion = `${prefix}${version}.ts`;
      if (!engineFiles.includes(companion)) {
        failures.push({
          rule: 'each frozen engine must ship matching rng-vX-Y-Z.ts and svg-vX-Y-Z.ts files',
          path: relative(root, join(frozenEngine, file)),
          fix: `add src/engines/${companion} (copy, do not re-export live random/render)`
        });
      }
    }
  }
}

// Languages and file types (docs/languages-and-file-types.md, PAT-250).
// TypeScript only for hand-written code; every other extension must be allowlisted.
for (const file of walkAllFiles(root)) {
  const rel = relative(root, file).split(sep).join('/');
  if (rel.startsWith('.git/') || rel.includes('/node_modules/')) continue;
  const base = rel.split('/').pop() ?? rel;
  const allowPath = PATH_ALLOWLIST.get(rel);
  if (allowPath) continue;
  if (EXTENSIONLESS_ALLOWLIST.has(base) && !base.includes('.')) continue;

  const ext = extensionOf(base);
  if (ext === null) {
    failures.push({
      rule: 'languages/file types: extensionless files need an explicit allowlist entry',
      path: rel,
      fix: 'add the path to EXTENSIONLESS_ALLOWLIST in scripts/check-structure.ts with a reason, or give it an allowed extension (docs/languages-and-file-types.md)'
    });
    continue;
  }

  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') {
    failures.push({
      rule: 'TypeScript only: hand-written .js/.mjs/.cjs is not allowed',
      path: rel,
      fix: 'convert to .ts and run with tsx / node --import tsx; if a tool truly requires JS, add the path to PATH_ALLOWLIST in scripts/check-structure.ts with a reason'
    });
    continue;
  }

  if (ext === 'sh' || ext === 'bash') {
    failures.push({
      rule: 'shell scripts need an explicit allowlist entry',
      path: rel,
      fix: 'prefer TypeScript; if bash is required, add the path to PATH_ALLOWLIST in scripts/check-structure.ts with a reason (docs/languages-and-file-types.md)'
    });
    continue;
  }

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    failures.push({
      rule: `languages/file types: '.${ext}' is not an allowed extension`,
      path: rel,
      fix: 'use an allowed type from docs/languages-and-file-types.md, or extend ALLOWED_EXTENSIONS / PATH_ALLOWLIST in scripts/check-structure.ts with a reason'
    });
  }
}

if (failures.length > 0) {
  console.error(`check-structure: ${failures.length} problem(s)\n`);
  for (const { rule, path, fix } of failures) {
    console.error(`  ${path}\n    rule: ${rule}\n    fix:  ${fix}\n`);
  }
  process.exit(1);
}

console.log('check-structure: ok');
