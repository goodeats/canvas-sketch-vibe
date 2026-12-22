import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { assertReleasedEngine } from '../engines.js';
import type { Scene } from '../scene.js';
import {
  type RecipeListQuery,
  type RecipePage,
  RecipeRevisionStore,
  type RecipeRow,
  type StoredRevision
} from './recipe-revision-store.js';
import {
  type RollFeedItem,
  type RollFeedPage,
  type RollFeedQuery,
  type RollListQuery,
  type RollRow,
  type RollRowPage,
  RollStore,
  type RollThread
} from './roll-store.js';
import * as schema from './schema.js';
import { StoreError } from './store-error.js';

const migrationsFolder = resolve(import.meta.dirname, '..', '..', 'migrations');

export const DEFAULT_DB_PATH = 'data/art.sqlite';

export type {
  RecipeListQuery,
  RecipePage,
  RecipeRow,
  StoredRevision
} from './recipe-revision-store.js';
export {
  decodeRecipeCursor,
  encodeRecipeCursor,
  RECIPE_LIST_DEFAULT_LIMIT,
  RECIPE_LIST_MAX_LIMIT
} from './recipe-revision-store.js';
export type {
  RollFeedItem,
  RollFeedPage,
  RollFeedQuery,
  RollListQuery,
  RollRow,
  RollRowPage,
  RollThread,
  RollThreadNode
} from './roll-store.js';
export {
  decodeRollCursor,
  encodeRollCursor,
  ROLL_FEED_DEFAULT_LIMIT,
  ROLL_FEED_MAX_LIMIT,
  ROLL_LIST_DEFAULT_LIMIT,
  ROLL_LIST_MAX_LIMIT
} from './roll-store.js';
export { StoreError };

function snapshotBeforeMigration(file: string) {
  const prefix = `${basename(file)}.bak-`;
  const directory = dirname(file);
  const destination = `${file}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const temporary = `${destination}.${randomUUID()}`;
  const source = new Database(file, { readonly: true });
  try {
    // Include committed WAL pages without changing the synchronous store API.
    source.prepare('VACUUM INTO ?').run(temporary);
    renameSync(temporary, destination);
  } finally {
    source.close();
    rmSync(temporary, { force: true });
  }
  const snapshots = readdirSync(directory)
    .filter(
      (name) =>
        name.startsWith(prefix) &&
        /^\d{4}(-\d{2}){2}T\d{2}(-\d{2}){2}-\d{3}Z$/.test(name.slice(prefix.length))
    )
    .sort();
  for (const old of snapshots.slice(0, -5)) rmSync(resolve(directory, old));
}

function pendingMigrations(path: string): number {
  const journal = JSON.parse(readFileSync(resolve(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as {
    entries: unknown[];
  };
  const db = new Database(path, { readonly: true });
  try {
    const table = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
      .get();
    const applied = table
      ? (db.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get() as { n: number }).n
      : 0;
    return journal.entries.length - applied;
  } finally {
    db.close();
  }
}

/**
 * Opens (creating if needed) the portable SQLite file and applies pending migrations.
 * An existing file is copied to `<file>.bak-<timestamp>` before any migration touches it.
 * Shared by `openStore()` and the app-layer `openAppStore()`.
 */
export function openMigratedSqlite(
  path: string = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH
): Database.Database {
  const file = path === ':memory:' ? path : resolve(path);
  if (file !== ':memory:') {
    if (existsSync(file) && pendingMigrations(file) > 0) {
      snapshotBeforeMigration(file);
    }
    mkdirSync(dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  sqlite.pragma('foreign_keys = ON');
  // Hosted deploys replicate with Litestream, which briefly holds write locks while it checkpoints.
  sqlite.pragma('busy_timeout = 5000');
  if (file !== ':memory:') sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return sqlite;
}

/**
 * Opens (creating if needed) the portable SQLite file and applies pending migrations.
 * Returns the recipe/roll store only. Hosted Studio/auth/share/saved-design APIs use
 * `openAppStore()` in `server/persistence/` (PAT-245).
 */
export function openStore(path: string = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH): RecipeStore {
  const sqlite = openMigratedSqlite(path);
  const db = drizzle(sqlite, { schema });
  return new RecipeStore(db, sqlite);
}

/**
 * Public store facade: one SQLite connection, recipe/revision + roll modules underneath.
 * Callers keep using this class; method signatures match the pre-split RecipeStore recipe/roll API.
 */
export class RecipeStore {
  private readonly revisions: RecipeRevisionStore;
  private readonly rollStore: RollStore;

  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly sqlite: Database.Database
  ) {
    this.revisions = new RecipeRevisionStore(db);
    this.rollStore = new RollStore(db);
  }

  close(): void {
    this.sqlite.close();
  }

  saveRecipe(
    input: unknown,
    options: { name?: string; engineVersion?: string } = {}
  ): { revision: StoredRevision; created: boolean } {
    return this.revisions.saveRecipe(input, options);
  }

  upgradeRevision(
    ref: string,
    options: { revision?: number; engineVersion: string }
  ): { original: StoredRevision; revision: StoredRevision; created: boolean } {
    return this.revisions.upgradeRevision(ref, options);
  }

  /**
   * Save a new roll (and a new revision when the source pin differs) at `engineVersion`.
   * Original revision, roll, seed, pin, and PNG bytes are left unchanged.
   * The new revision (if any), roll insert, and recipes.updatedAt change share one transaction.
   */
  upgradeRoll(input: {
    rollId: string;
    engineVersion: string;
    itemCount: number;
    png: Buffer;
    pngWidth: number;
    /** Resolved scene for the upgraded roll. Prefer this over copying the source scene. */
    scene?: Scene;
    sceneJson?: string | null;
  }): {
    original: RollRow;
    originalRevision: StoredRevision;
    revision: StoredRevision;
    createdRevision: boolean;
    roll: RollRow;
  } {
    assertReleasedEngine(input.engineVersion);
    const original = this.rollStore.getRollRow(input.rollId);
    const originalRevision = this.revisions.getRevision(original.recipe, original.revision);
    const sceneJson =
      input.scene !== undefined
        ? JSON.stringify(input.scene)
        : (input.sceneJson ?? this.rollStore.readSceneJson(input.rollId) ?? null);
    return this.db.transaction(
      (tx) => {
        const { revision, created } = this.revisions.copyRevisionAtEngine(
          tx,
          originalRevision,
          input.engineVersion
        );
        const id = randomUUID();
        this.rollStore.assertParentLink(id, input.rollId, tx);
        this.rollStore.insertRollRow(tx, {
          id,
          revisionId: revision.revisionId,
          seed: original.seed,
          engineVersion: input.engineVersion,
          itemCount: input.itemCount,
          png: input.png,
          pngWidth: input.pngWidth,
          sceneJson,
          parentRollId: input.rollId
        });
        return {
          original,
          originalRevision,
          revision,
          createdRevision: created,
          roll: this.rollStore.getRollRow(id, tx)
        };
      },
      { behavior: 'immediate' }
    );
  }

  getRevision(ref: string, revision?: number): StoredRevision {
    return this.revisions.getRevision(ref, revision);
  }

  listRecipes(): RecipeRow[] {
    return this.revisions.listRecipes();
  }

  listRecipePage(options: RecipeListQuery = {}): RecipePage {
    return this.revisions.listRecipePage(options);
  }

  createBatch(...args: Parameters<RollStore['createBatch']>) {
    return this.rollStore.createBatch(...args);
  }
  getBatch(...args: Parameters<RollStore['getBatch']>) {
    return this.rollStore.getBatch(...args);
  }
  listBatches(...args: Parameters<RollStore['listBatches']>) {
    return this.rollStore.listBatches(...args);
  }
  listBatchRolls(...args: Parameters<RollStore['listBatchRolls']>) {
    return this.rollStore.listBatchRolls(...args);
  }
  setTriageStatus(...args: Parameters<RollStore['setTriageStatus']>) {
    return this.rollStore.setTriageStatus(...args);
  }
  setTriageStatusMany(...args: Parameters<RollStore['setTriageStatusMany']>) {
    return this.rollStore.setTriageStatusMany(...args);
  }
  rejectUnreviewedInBatch(...args: Parameters<RollStore['rejectUnreviewedInBatch']>) {
    return this.rollStore.rejectUnreviewedInBatch(...args);
  }
  keepStarredRejectRestInBatch(...args: Parameters<RollStore['keepStarredRejectRestInBatch']>) {
    return this.rollStore.keepStarredRejectRestInBatch(...args);
  }
  addRoll(...args: Parameters<RollStore['addRoll']>) {
    return this.rollStore.addRoll(...args);
  }
  getRollThread(rollId: string): RollThread {
    return this.rollStore.getRollThread(rollId);
  }

  listRolls(options: Omit<RollListQuery, 'cursor'> = {}): RollRow[] {
    return this.rollStore.listRolls(options);
  }

  listRollPage(options: RollListQuery = {}): RollRowPage {
    return this.rollStore.listRollPage(options);
  }

  listRollFeed(options: RollFeedQuery = {}): RollFeedPage {
    return this.rollStore.listRollFeed(options);
  }

  getRollFeed(rollId: string): RollFeedItem {
    return this.rollStore.getRollFeed(rollId);
  }

  listRollEngines(): string[] {
    return this.rollStore.listRollEngines();
  }

  setStarred(rollId: string, starred: boolean): RollRow {
    return this.rollStore.setStarred(rollId, starred);
  }

  getRollPng(rollId: string): { roll: RollRow; png: Buffer } {
    return this.rollStore.getRollPng(rollId);
  }

  getRollScene(rollId: string): Scene | null {
    return this.rollStore.getRollScene(rollId);
  }
}
