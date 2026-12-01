#!/usr/bin/env node
// Structural lint for rules that agents kept re-learning from prose.
// Each check prints the rule, the offending path, and how to fix it.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const sourceExtensions = /\.(ts|tsx|mts|mjs|js|css)$/;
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

const failures = [];

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (sourceExtensions.test(entry)) out.push(full);
  }
  return out;
}

function stem(filename) {
  return filename.replace(sourceExtensions, '').replace(/\.d$/, '');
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
const textForHostCheck = /\.(md|example|yml|yaml|ts|tsx|mjs|js|json)$/;

function walkText(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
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

if (failures.length > 0) {
  console.error(`check-structure: ${failures.length} problem(s)\n`);
  for (const { rule, path, fix } of failures) {
    console.error(`  ${path}\n    rule: ${rule}\n    fix:  ${fix}\n`);
  }
  process.exit(1);
}

console.log('check-structure: ok');
