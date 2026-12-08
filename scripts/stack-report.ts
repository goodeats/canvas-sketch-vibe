#!/usr/bin/env node
// Prints a markdown table of every dependency in the root and workspace package.json files:
// declared range, latest version, last publish date, weekly downloads, and whether a major is behind.
// Usage: tsx scripts/stack-report.ts [--only name1,name2]

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > -1 ? new Set(process.argv[onlyArg + 1].split(',')) : null;

function readManifest(dir) {
  const file = join(dir, 'package.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

const manifests = [{ where: '.', manifest: readManifest(root) }];
const packagesDir = join(root, 'packages');
if (existsSync(packagesDir)) {
  for (const name of readdirSync(packagesDir)) {
    const manifest = readManifest(join(packagesDir, name));
    if (manifest) manifests.push({ where: `packages/${name}`, manifest });
  }
}

const deps = [];
for (const { where, manifest } of manifests) {
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, range] of Object.entries(manifest[field] ?? {}) as [string, string][]) {
      if (range.startsWith('workspace:') || range.startsWith('file:')) continue;
      if (only && !only.has(name)) continue;
      deps.push({ name, range, where, dev: field === 'devDependencies' });
    }
  }
}

const major = (version) => Number.parseInt(String(version).replace(/^[^\d]*/, ''), 10);

async function lookup(dep) {
  try {
    const [meta, downloads] = await Promise.all([
      fetch(`https://registry.npmjs.org/${dep.name.replace('/', '%2F')}`).then((r) => r.json()),
      fetch(`https://api.npmjs.org/downloads/point/last-week/${dep.name}`).then((r) => r.json())
    ]);
    const pkg = meta as { 'dist-tags'?: { latest?: string }; time?: Record<string, string> };
    const latest = pkg['dist-tags']?.latest;
    const times = pkg.time;
    const weekly = downloads as { downloads?: number };
    return {
      ...dep,
      latest,
      published: (latest && times?.[latest]?.slice(0, 10)) || '?',
      weekly: weekly.downloads ?? 0,
      majorBehind: latest ? major(latest) > major(dep.range) : false
    };
  } catch (error) {
    return { ...dep, latest: '?', published: '?', weekly: 0, majorBehind: false, error: String(error) };
  }
}

const results = [];
for (let index = 0; index < deps.length; index += 8) {
  results.push(...(await Promise.all(deps.slice(index, index + 8).map(lookup))));
}

results.sort((a, b) => Number(b.majorBehind) - Number(a.majorBehind) || a.name.localeCompare(b.name));

console.log(`Stack report ${new Date().toISOString().slice(0, 10)} (${results.length} packages)\n`);
console.log('| Package | Where | Declared | Latest | Published | Weekly downloads | Major behind |');
console.log('| ------- | ----- | -------- | ------ | --------- | ---------------- | ------------ |');
for (const r of results) {
  console.log(
    `| ${r.name}${r.dev ? ' (dev)' : ''} | ${r.where} | ${r.range} | ${r.latest} | ${r.published} | ${r.weekly.toLocaleString('en-US')} | ${r.majorBehind ? '**yes**' : ''} |`
  );
}
