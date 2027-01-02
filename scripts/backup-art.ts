#!/usr/bin/env node
// Snapshot everything saved locally: `npm run backup`. Writes `<ART_BACKUP_DIR>/<timestamp>/` (default `data/backups`).
// Point ART_BACKUP_DIR at a synced folder (iCloud Drive, Dropbox) so the copy also lives off this machine.

import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import Database from 'better-sqlite3';

const root = process.cwd();
const dbPath = resolve(process.env.ART_DB_PATH ?? 'data/art.sqlite');
const backupRoot = resolve(process.env.ART_BACKUP_DIR ?? 'data/backups');
const dest = join(backupRoot, new Date().toISOString().replace(/[:.]/g, '-'));

// Legacy editor output is git-ignored; committed examples (`sketches/assets/example-*`) are already in git.
const assetsDir = join(root, 'sketches', 'assets');
const legacyDirs = [
  join(root, 'sketches', 'my'),
  join(root, 'templates', 'my'),
  ...(existsSync(assetsDir)
    ? readdirSync(assetsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('example-'))
        .map((entry) => join(assetsDir, entry.name))
    : [])
].filter((dir) => existsSync(dir));

if (!existsSync(dbPath) && legacyDirs.length === 0) {
  console.error(
    `backup: nothing to back up (no ${relative(root, dbPath)}, no sketches/my, no templates/my, no uploaded assets)`
  );
  process.exit(1);
}

mkdirSync(dest, { recursive: true });
const saved = [];

if (existsSync(dbPath)) {
  // SQLite's online backup API gives a consistent copy even while the CLI or MCP server is writing.
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    await db.backup(join(dest, 'art.sqlite'));
  } finally {
    db.close();
  }
  saved.push('art.sqlite');
}

for (const dir of legacyDirs) {
  const target = relative(root, dir);
  cpSync(dir, join(dest, target), { recursive: true });
  saved.push(target);
}

console.log(JSON.stringify({ backup: dest, saved }));
if (!process.env.ART_BACKUP_DIR) {
  console.error(
    'backup: saved on this machine only. Set ART_BACKUP_DIR to a synced folder for an off-machine copy.'
  );
}
