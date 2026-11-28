#!/usr/bin/env node
// Re-render a guide's images from its manifest: `npm run guide:render -- <guide-dir-name>` (or no arg for all).
// Images are `images/<recipe name>-<seed>.png`, produced by the real CLI so guides show exactly what users get.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const guidesDir = join(root, 'docs', 'guides');
const tsx = join(root, 'node_modules', '.bin', 'tsx');
const cli = join(root, 'packages', 'triangle-core', 'src', 'cli.ts');

const engineVersion = execFileSync(tsx, [cli, '--version'], { encoding: 'utf8' }).trim();
const requested = process.argv[2];
const guides = readdirSync(guidesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && (!requested || entry.name === requested))
  .map((entry) => join(guidesDir, entry.name));

if (guides.length === 0) {
  console.error(`render-guide: no guide named "${requested}" in docs/guides/`);
  process.exit(1);
}

for (const guide of guides) {
  const manifestPath = join(guide, 'guide.json');
  if (!existsSync(manifestPath)) {
    if (requested) {
      console.error(`render-guide: ${guide} is a narrative guide with no guide.json`);
      process.exit(1);
    }
    continue;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const { recipe, seed, width } of manifest.images) {
    const line = execFileSync(
      tsx,
      [
        cli,
        'roll',
        join(guide, recipe),
        '-s',
        seed,
        '-f',
        'png',
        '-w',
        String(width ?? manifest.width),
        '-o',
        join(guide, 'images')
      ],
      { encoding: 'utf8' }
    );
    console.log(JSON.parse(line).png.replace(`${root}/`, ''));
  }
  manifest.engineVersion = engineVersion;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
