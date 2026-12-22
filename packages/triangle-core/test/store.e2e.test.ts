import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  artworkVariants,
  campaigns,
  campaignVariantPublications,
  campaignVariants,
  collectionRolls,
  collections,
  connections,
  oauthAttempts,
  offerRolls,
  offers,
  publications,
  rollShares,
  savedDesignLinks,
  savedDesigns,
  sessions,
  users
} from '../../../server/persistence/schema.js';
import { ENGINE_VERSION, UNRESOLVED_ENGINE_PIN } from '../src/index.js';
import { openStore } from '../src/store/index.js';
import { batches, recipeRevisions, recipes, rolls } from '../src/store/schema.js';

it('snapshots committed WAL writes before migration and keeps five snapshots', () => {
  const dir = mkdtempSync(join(tmpdir(), 'migration-'));
  const file = join(dir, 'art.sqlite');
  for (let day = 1; day <= 5; day++) {
    writeFileSync(`${file}.bak-2000-01-0${day}T00-00-00-000Z`, '');
  }
  const writer = new Database(file);
  try {
    writer.pragma('journal_mode=WAL');
    writer.exec('CREATE TABLE probe(value); INSERT INTO probe VALUES (42)');
    openStore(file).close();
    const snapshots = readdirSync(dir)
      .filter((name) => name.startsWith('art.sqlite.bak-'))
      .sort();
    expect(snapshots).toHaveLength(5);
    expect(snapshots[0]).toContain('2000-01-02');
    const latest = snapshots.at(-1);
    if (!latest) throw new Error('Missing migration snapshot');
    const copy = new Database(join(dir, latest), { readonly: true });
    try {
      expect(copy.prepare('SELECT value FROM probe').pluck().get()).toBe(42);
      expect(copy.pragma('table_info(rolls)')).toHaveLength(0);
    } finally {
      copy.close();
    }
  } finally {
    writer.close();
  }
});

const run = promisify(execFile);
const packageRoot = join(import.meta.dirname, '..');
const cli = join(packageRoot, 'src', 'cli.ts');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const greenField = join(packageRoot, 'fixtures', 'recipes', 'v1', 'green-field.json');
const greenFieldJson = JSON.parse(readFileSync(greenField, 'utf8'));

describe('recipe store via the CLI', () => {
  let dir: string;
  let dbPath: string;

  async function triangle(...args: string[]) {
    try {
      const { stdout, stderr } = await run(tsx, [cli, '--db', dbPath, ...args], { cwd: dir });
      const lines = () =>
        stdout.trim()
          ? stdout
              .trim()
              .split('\n')
              .map((line) => JSON.parse(line))
          : [];
      return {
        code: 0,
        stdout,
        stderr,
        get lines() {
          return lines();
        }
      };
    } catch (error) {
      const failed = error as { code: number; stdout: string; stderr: string };
      return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr, lines: [] };
    }
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'triangle-store-'));
    dbPath = join(dir, 'data', 'art.sqlite');
  });

  function applyJournaledMigrations(sqlite: Database.Database, tags: string[]) {
    const journal = JSON.parse(
      readFileSync(join(packageRoot, 'migrations', 'meta', '_journal.json'), 'utf8')
    ) as { entries: { tag: string; when: number }[] };
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        hash text NOT NULL,
        created_at numeric
      );
    `);
    for (const tag of tags) {
      const sql = readFileSync(join(packageRoot, 'migrations', `${tag}.sql`), 'utf8');
      for (const statement of sql.split('--> statement-breakpoint')) {
        const chunk = statement.trim();
        if (chunk) sqlite.exec(chunk);
      }
      const when = journal.entries.find((entry) => entry.tag === tag)?.when;
      expect(when).toEqual(expect.any(Number));
      sqlite.exec(`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('${tag}', ${when});`);
    }
  }

  it('saves revisions only when the recipe changes, and exports each exactly as saved', async () => {
    expect((await triangle('save', greenField)).lines[0]).toMatchObject({
      name: 'green-field',
      revision: 1,
      engineVersion: ENGINE_VERSION,
      created: true
    });
    expect((await triangle('save', greenField)).lines[0]).toMatchObject({ revision: 1, created: false });

    const edited = structuredClone(greenFieldJson);
    edited.layers[0].designs.layout.count = 100;
    const editedFile = join(dir, 'edited.json');
    writeFileSync(editedFile, JSON.stringify(edited));
    expect((await triangle('save', editedFile)).lines[0]).toMatchObject({ revision: 2, created: true });

    expect(JSON.parse((await triangle('export', 'green-field', '-r', '1')).stdout)).toEqual(greenFieldJson);
    expect(JSON.parse((await triangle('export', 'green-field')).stdout)).toEqual(edited);
    expect((await triangle('recipes')).lines).toMatchObject([{ name: 'green-field', revision: 2 }]);
  });

  it('stores rolls, stars them, and the stored PNG reproduces from its seed', async () => {
    const rolled = await triangle('roll', greenField, '--save', '-n', '2', '-f', 'none', '-w', '200');
    expect(rolled.code).toBe(0);
    expect(rolled.lines).toHaveLength(2);
    expect(rolled.lines[0]).toMatchObject({
      recipe: 'green-field',
      revision: 1,
      engineVersion: ENGINE_VERSION
    });
    expect(existsSync(join(dir, 'rolls'))).toBe(false);

    const [first] = rolled.lines;
    expect((await triangle('star', first.rollId)).lines[0]).toMatchObject({
      id: first.rollId,
      starred: true
    });
    expect((await triangle('rolls', 'green-field', '--starred')).lines.map((r) => r.id)).toEqual([
      first.rollId
    ]);
    expect((await triangle('rolls')).lines).toHaveLength(2);

    const exported = (await triangle('export-roll', first.rollId, '-o', 'out')).lines[0];
    const rerolled = (await triangle('roll', 'green-field', '-s', first.seed, '-f', 'png', '-w', '200'))
      .lines[0];
    expect(readFileSync(rerolled.png).equals(readFileSync(exported.path))).toBe(true);

    const large = (await triangle('export-roll', first.rollId, '-o', 'out', '-w', '2000')).lines[0];
    expect(large.width).toBe(2000);
    expect(readFileSync(large.path).readUInt32BE(16)).toBe(2000);
  });

  it('exports a stored roll as a deterministic plot SVG', async () => {
    const rolled = await triangle('roll', greenField, '--save', '-s', 'plot-roll', '-f', 'none');
    expect(rolled.code).toBe(0);
    const rollId = rolled.lines[0].rollId as string;

    const first = await triangle('export-roll', rollId, '--plot', '-o', 'plot-a');
    expect(first.code).toBe(0);
    expect(first.lines[0]).toMatchObject({ id: rollId, plot: true });
    const plot = readFileSync(first.lines[0].path as string, 'utf8');
    expect(plot).toContain('inkscape:groupmode="layer"');
    expect(plot).not.toContain('<rect');

    const second = await triangle('export-roll', rollId, '--plot', '-o', 'plot-b');
    expect(second.code).toBe(0);
    expect(readFileSync(second.lines[0].path as string, 'utf8')).toBe(plot);
  });

  it('rejects an invalid recipe without storing anything', async () => {
    const bad = join(dir, 'bad.json');
    writeFileSync(bad, JSON.stringify({ ...greenFieldJson, canvas: { width: 0 } }));
    const result = await triangle('save', bad);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('invalid recipe');
    expect((await triangle('recipes')).lines).toEqual([]);
  });

  it('reports unknown stored recipes and rolls plainly', async () => {
    expect((await triangle('roll', 'nope')).stderr).toContain('no stored recipe named or with id "nope"');
    expect((await triangle('star', 'missing')).stderr).toContain('no roll with id "missing"');
  });

  it('migrates a fresh file to match schema.ts, and reopening needs no backup', async () => {
    await triangle('recipes');
    await triangle('recipes');
    expect(readdirSync(join(dir, 'data'))).toEqual(['art.sqlite']);

    const sqlite = new Database(dbPath, { readonly: true });
    for (const table of [
      recipes,
      recipeRevisions,
      rolls,
      batches,
      rollShares,
      users,
      connections,
      sessions,
      oauthAttempts,
      artworkVariants,
      collections,
      collectionRolls,
      offers,
      offerRolls,
      publications,
      campaigns,
      campaignVariants,
      campaignVariantPublications,
      savedDesigns,
      savedDesignLinks
    ]) {
      const { name, columns } = getTableConfig(table);
      const actual = (
        sqlite.prepare(`SELECT name FROM pragma_table_xinfo('${name}')`).all() as { name: string }[]
      )
        .map((c) => c.name)
        .sort();
      expect(actual, `${name}: schema.ts and migrations/ disagree; run db:generate`).toEqual(
        columns.map((c) => c.name).sort()
      );
    }
    const revision = sqlite.prepare('SELECT count(*) AS n FROM recipe_revisions').get() as { n: number };
    expect(revision.n).toBe(0);
    sqlite.close();
  });

  it('upgrades a DB stopped at 0000_init, keeping recipes, and adds auth tables', async () => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    const initSql = readFileSync(join(packageRoot, 'migrations', '0000_init.sql'), 'utf8');
    const journal = JSON.parse(
      readFileSync(join(packageRoot, 'migrations', 'meta', '_journal.json'), 'utf8')
    ) as { entries: { tag: string; when: number }[] };
    const initWhen = journal.entries.find((entry) => entry.tag === '0000_init')?.when;
    expect(initWhen).toEqual(expect.any(Number));

    const sqlite = new Database(dbPath);
    for (const statement of initSql.split('--> statement-breakpoint')) {
      const sql = statement.trim();
      if (sql) sqlite.exec(sql);
    }
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        hash text NOT NULL,
        created_at numeric
      );
      INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('0000_init', ${initWhen});
      INSERT INTO recipes (id, name, created_at, updated_at)
        VALUES ('kept-id', 'kept-recipe', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    `);
    sqlite.close();

    expect((await triangle('recipes')).lines).toEqual([]);

    const upgraded = new Database(dbPath, { readonly: true });
    expect(upgraded.prepare('SELECT name FROM recipes').all()).toEqual([{ name: 'kept-recipe' }]);
    for (const table of [
      recipeRevisions,
      rollShares,
      users,
      connections,
      sessions,
      oauthAttempts,
      artworkVariants,
      collections,
      collectionRolls,
      offers,
      offerRolls,
      publications,
      campaigns,
      campaignVariants,
      campaignVariantPublications,
      savedDesigns,
      savedDesignLinks
    ]) {
      const { name, columns } = getTableConfig(table);
      const actual = (
        upgraded.prepare(`SELECT name FROM pragma_table_xinfo('${name}')`).all() as { name: string }[]
      )
        .map((c) => c.name)
        .sort();
      expect(actual, `${name}: schema.ts and migrations/ disagree; run db:generate`).toEqual(
        columns.map((c) => c.name).sort()
      );
    }
    upgraded.close();
  });

  it('upgrades a DB stopped at 0001_auth-tables, keeping users, and adds oauth_attempts', async () => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    const sqlite = new Database(dbPath);
    applyJournaledMigrations(sqlite, ['0000_init', '0001_auth-tables']);
    sqlite.exec(`
      INSERT INTO users (id, username, name, email, created_at, updated_at)
        VALUES ('kept-user', 'goodeats', 'Pat', NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    `);
    sqlite.close();

    expect((await triangle('recipes')).lines).toEqual([]);

    const upgraded = new Database(dbPath, { readonly: true });
    expect(upgraded.prepare('SELECT username FROM users').all()).toEqual([{ username: 'goodeats' }]);
    for (const table of [oauthAttempts, recipeRevisions]) {
      const { name, columns } = getTableConfig(table);
      const actual = (
        upgraded.prepare(`SELECT name FROM pragma_table_xinfo('${name}')`).all() as { name: string }[]
      )
        .map((c) => c.name)
        .sort();
      expect(actual, `${name}: schema.ts and migrations/ disagree; run db:generate`).toEqual(
        columns.map((c) => c.name).sort()
      );
    }
    upgraded.close();
  });

  it('upgrades a DB stopped at 0005 with its rolls intact and adds the studio tables', async () => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    const sqlite = new Database(dbPath);
    applyJournaledMigrations(sqlite, [
      '0000_init',
      '0001_auth-tables',
      '0002_oauth-attempts',
      '0003_revision-engine-version',
      '0004_parent-roll-id',
      '0005_roll-scene-json'
    ]);
    sqlite.exec(`
      INSERT INTO recipes (id, name, created_at, updated_at)
        VALUES ('kept-recipe-id', 'kept-recipe', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO recipe_revisions (id, recipe_id, revision, recipe_json, engine_version, created_at)
        VALUES ('kept-revision-id', 'kept-recipe-id', 1, '${JSON.stringify(greenFieldJson)}', '${ENGINE_VERSION}', '2026-01-01T00:00:00.000Z');
      INSERT INTO rolls (id, revision_id, seed, engine_version, item_count, starred, png, png_width, created_at)
        VALUES ('kept-roll-id', 'kept-revision-id', 'kept-seed', '${ENGINE_VERSION}', 4, 0, 'png', 120, '2026-01-02T00:00:00.000Z');
    `);
    sqlite.close();

    expect((await triangle('recipes')).lines).toEqual([
      { id: 'kept-recipe-id', name: 'kept-recipe', revision: 1, updatedAt: expect.any(String) }
    ]);

    const upgraded = new Database(dbPath, { readonly: true });
    expect(
      upgraded
        .prepare(
          'SELECT id, seed, engine_version, batch_id, triage_status, curation_notes FROM rolls WHERE id = ?'
        )
        .get('kept-roll-id')
    ).toEqual({
      id: 'kept-roll-id',
      seed: 'kept-seed',
      engine_version: ENGINE_VERSION,
      batch_id: null,
      triage_status: null,
      curation_notes: ''
    });
    for (const table of [
      rollShares,
      artworkVariants,
      collections,
      collectionRolls,
      offers,
      offerRolls,
      publications,
      campaigns,
      campaignVariants,
      campaignVariantPublications,
      savedDesigns,
      savedDesignLinks
    ]) {
      const { name, columns } = getTableConfig(table);
      const actual = (
        upgraded.prepare(`SELECT name FROM pragma_table_xinfo('${name}')`).all() as { name: string }[]
      )
        .map((c) => c.name)
        .sort();
      expect(actual, `${name}: schema.ts and migrations/ disagree; run db:generate`).toEqual(
        columns.map((c) => c.name).sort()
      );
    }
    upgraded.close();
  });

  it('backfills mixed history on a #69-state DB (0000–0002) via 0003', async () => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    const fixture = JSON.parse(
      readFileSync(
        join(packageRoot, 'fixtures', 'migrations', 'pre-pinning', 'revision-engine-version.json'),
        'utf8'
      )
    ) as {
      revisions: {
        id: string;
        recipeId: string;
        name: string;
        expect: string;
        recipe: unknown;
        rolls: { id: string; engineVersion: string; seed: string }[];
      }[];
    };
    const snap2 = JSON.parse(
      readFileSync(join(packageRoot, 'migrations', 'meta', '0002_snapshot.json'), 'utf8')
    ) as { id: string };
    const snap3 = JSON.parse(
      readFileSync(join(packageRoot, 'migrations', 'meta', '0003_snapshot.json'), 'utf8')
    ) as { id: string; prevId: string };
    expect(snap3.prevId).toBe(snap2.id);

    const sqlite = new Database(dbPath);
    applyJournaledMigrations(sqlite, ['0000_init', '0001_auth-tables', '0002_oauth-attempts']);
    expect(
      sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'oauth_attempts'").get()
    ).toEqual({ name: 'oauth_attempts' });
    expect(
      sqlite
        .prepare("SELECT 1 AS ok FROM pragma_table_xinfo('recipe_revisions') WHERE name = 'engine_version'")
        .get()
    ).toBeUndefined();

    const insertRecipe = sqlite.prepare(
      `INSERT INTO recipes (id, name, created_at, updated_at)
       VALUES (?, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
    );
    const insertRevision = sqlite.prepare(
      `INSERT INTO recipe_revisions (id, recipe_id, revision, recipe_json, created_at)
       VALUES (?, ?, 1, ?, '2026-01-01T00:00:00.000Z')`
    );
    const insertRoll = sqlite.prepare(
      `INSERT INTO rolls (id, revision_id, seed, engine_version, item_count, starred, png, png_width, created_at)
       VALUES (?, ?, ?, ?, 4, 0, ?, 100, '2026-01-01T00:00:00.000Z')`
    );
    const png = Buffer.from('png');
    for (const row of fixture.revisions) {
      insertRecipe.run(row.recipeId, row.name);
      insertRevision.run(row.id, row.recipeId, JSON.stringify(row.recipe));
      for (const roll of row.rolls) {
        insertRoll.run(roll.id, row.id, roll.seed, roll.engineVersion, png);
      }
    }
    sqlite.close();

    const listed = await triangle('recipes');
    expect(listed.code).toBe(0);

    const upgraded = new Database(dbPath, { readonly: true });
    expect(
      upgraded
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'oauth_attempts'")
        .get()
    ).toEqual({ name: 'oauth_attempts' });
    for (const row of fixture.revisions) {
      expect(
        upgraded.prepare('SELECT engine_version AS engine FROM recipe_revisions WHERE id = ?').get(row.id),
        row.id
      ).toEqual({ engine: row.expect });
    }
    upgraded.close();

    const from10 = await triangle('roll', 'pre-pin-1.0.0-rolled', '-s', 'a', '-f', 'none');
    expect(from10.code).toBe(0);
    expect(from10.lines[0]).toMatchObject({ engineVersion: '1.0.0' });

    const crossRelease = await triangle('roll', 'pre-pin-cross-release-1.1.0-rolls', '-s', 'a', '-f', 'none');
    expect(crossRelease.code).toBe(1);
    expect(crossRelease.stderr).toContain('unresolved');

    const matchStroke = await triangle('roll', 'pre-pin-match-stroke-unrolled', '-s', 'a', '-f', 'none');
    expect(matchStroke.code).toBe(0);
    expect(matchStroke.lines[0]).toMatchObject({ engineVersion: '1.1.0' });

    const matchStrokeRolled = await triangle(
      'roll',
      'pre-pin-match-stroke-1.1.0-rolls',
      '-s',
      'a',
      '-f',
      'none'
    );
    expect(matchStrokeRolled.code).toBe(0);
    expect(matchStrokeRolled.lines[0]).toMatchObject({ engineVersion: '1.1.0' });

    const unrolled = await triangle('roll', 'pre-pin-uncertain-unrolled', '-s', 'a', '-f', 'none');
    expect(unrolled.code).toBe(1);
    expect(unrolled.stderr).toContain('unresolved');
    expect(unrolled.stderr).not.toMatch(/guess|defaulted to 1\.0\.0/);

    const generic11 = await triangle(
      'roll',
      'pre-pin-generic-unrolled-1.1.0-origin',
      '-s',
      'a',
      '-f',
      'none'
    );
    expect(generic11.code).toBe(1);
    expect(generic11.stderr).toContain('unresolved');

    const mixed = await triangle('roll', 'pre-pin-mixed-rolls', '-s', 'old', '-f', 'none');
    expect(mixed.code).toBe(1);
    expect(mixed.stderr).toContain('unresolved');

    const unavailable = await triangle('roll', 'pre-pin-unavailable-rolls', '-s', 'a', '-f', 'none');
    expect(unavailable.code).toBe(1);
    expect(unavailable.stderr).toContain('unresolved');

    const saved = await triangle('save', greenField);
    expect(saved.lines[0]).toMatchObject({
      name: 'green-field',
      revision: 1,
      engineVersion: ENGINE_VERSION,
      created: true
    });
    expect(UNRESOLVED_ENGINE_PIN).toBe('unresolved');
  });

  it('adds parent_roll_id on a DB that already has 0003 and leaves existing rolls as roots', async () => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    const sqlite = new Database(dbPath);
    applyJournaledMigrations(sqlite, [
      '0000_init',
      '0001_auth-tables',
      '0002_oauth-attempts',
      '0003_revision-engine-version'
    ]);
    expect(
      sqlite.prepare("SELECT 1 AS ok FROM pragma_table_xinfo('rolls') WHERE name = 'parent_roll_id'").get()
    ).toBeUndefined();
    sqlite.exec(`
      INSERT INTO recipes (id, name, created_at, updated_at)
        VALUES ('kept-recipe', 'kept-recipe', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO recipe_revisions (id, recipe_id, revision, recipe_json, engine_version, created_at)
        VALUES (
          'kept-revision',
          'kept-recipe',
          1,
          '{"schemaVersion":1,"name":"kept-recipe","canvas":{"width":64,"height":64,"background":"#111111"},"layers":[{"designs":{"layout":{"style":"random","count":1},"size":{"min":10,"max":10,"format":"percent","basis":"canvas-width"},"palette":["#ffffff"],"fill":{"basis":"defined","color":"#ffffff"}}}]}',
          '1.0.0',
          '2026-01-01T00:00:00.000Z'
        );
      INSERT INTO rolls (id, revision_id, seed, engine_version, item_count, starred, png, png_width, created_at)
        VALUES ('kept-roll', 'kept-revision', 'kept-seed', '1.0.0', 1, 0, x'89504e47', 64, '2026-01-01T00:00:00.000Z');
    `);
    sqlite.close();

    expect((await triangle('recipes')).code).toBe(0);
    const upgraded = new Database(dbPath, { readonly: true });
    const parent = upgraded
      .prepare('SELECT parent_roll_id AS parentRollId, seed FROM rolls WHERE id = ?')
      .get('kept-roll');
    expect(parent).toEqual({ parentRollId: null, seed: 'kept-seed' });
    const foreignKeys = upgraded.prepare('PRAGMA foreign_key_list(rolls)').all() as {
      from: string;
      on_delete: string;
    }[];
    expect(foreignKeys.find((key) => key.from === 'parent_roll_id')?.on_delete).toBe('RESTRICT');
    const { columns } = getTableConfig(rolls);
    const actual = (
      upgraded.prepare("SELECT name FROM pragma_table_xinfo('rolls')").all() as { name: string }[]
    )
      .map((column) => column.name)
      .sort();
    expect(actual).toEqual(columns.map((column) => column.name).sort());
    upgraded.close();
  });

  it('rolls a stored 1.0.0 revision by name on a 1.1.0 binary', async () => {
    expect((await triangle('save', greenField)).lines[0]).toMatchObject({
      name: 'green-field',
      revision: 1,
      engineVersion: ENGINE_VERSION
    });
    const sqlite = new Database(dbPath);
    sqlite.prepare(`UPDATE recipe_revisions SET engine_version = '1.0.0'`).run();
    sqlite.close();

    const rolled = await triangle('roll', 'green-field', '-s', 'golden', '-f', 'none', '--scene');
    expect(rolled.code).toBe(0);
    expect(rolled.lines[0]).toMatchObject({ engineVersion: '1.0.0' });
    const scenePath = rolled.lines[0].scene as string;
    const scene = JSON.parse(readFileSync(scenePath, 'utf8')) as { engineVersion: string };
    expect(scene.engineVersion).toBe('1.0.0');
  });

  it('saves, applies, and lists named palettes through the CLI', async () => {
    expect((await triangle('save', greenField)).code).toBe(0);
    const saved = await triangle('save-palette', 'Sunset', '--colors', '#e85d4c,#f4a261');
    expect(saved.code).toBe(0);
    expect(saved.lines[0]).toMatchObject({
      kind: 'palette',
      name: 'Sunset',
      colors: ['#e85d4c', '#f4a261'],
      created: true
    });

    const linked = await triangle('apply-palette', 'Sunset', 'green-field', '--layer', '0', '--link');
    expect(linked.code).toBe(0);
    expect(linked.lines[0]).toMatchObject({ mode: 'link', recipe: 'green-field', layerIndex: 0 });

    const listed = await triangle('palettes');
    expect(listed.code).toBe(0);
    expect(listed.lines[0]).toMatchObject({ name: 'Sunset', linkCount: 1 });

    const overwritten = await triangle('save-palette', 'Sunset', '--colors', '#112233');
    expect(overwritten.code).toBe(0);
    expect(overwritten.lines[0]).toMatchObject({
      created: false,
      propagated: [expect.objectContaining({ recipe: 'green-field', created: true })]
    });

    const deleted = await triangle('delete-palette', 'Sunset');
    expect(deleted.code).toBe(0);
    expect((await triangle('palettes')).lines).toEqual([]);
  });
});
