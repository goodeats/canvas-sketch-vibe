import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { assertReleasedEngine } from '../engines.js';
import {
  assertFieldsForEngine,
  assertItemBudget,
  assertPngLimitsForEngine,
  engineAppliesItemBudget,
  parseRecipe,
  type Recipe
} from '../recipe/parse-recipe.js';
import type { Scene } from '../scene.js';
import { ENGINE_VERSION } from '../version.js';
import { ArtworkStore } from './artwork-store.js';
import { AuthStore } from './auth-store.js';
import { summarizeRollChange } from './roll-thread-summary.js';
import { SavedDesignStore } from './saved-design-store.js';
import * as schema from './schema.js';
import { recipeRevisions, recipes, rolls } from './schema.js';
import { ShareStore } from './share-store.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

const migrationsFolder = resolve(import.meta.dirname, '..', '..', 'migrations');

export const DEFAULT_DB_PATH = 'data/art.sqlite';

export { StoreError };

export interface StoredRevision {
  recipeId: string;
  name: string;
  revisionId: string;
  revision: number;
  /** Exact engine SemVer this revision is pinned to. Distinct from recipe schemaVersion. */
  engineVersion: string;
  /** The JSON exactly as saved; may be an older schemaVersion. */
  json: unknown;
  /** Migrated to the current schema with defaults applied. */
  recipe: Recipe;
}

export interface RollRow {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  starred: boolean;
  pngWidth: number;
  createdAt: string;
  /** Null when this roll starts a thread. */
  parentRollId: string | null;
}

/** One node in a roll thread. `children` are newest-first. */
export interface RollThreadNode {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  parentRollId: string | null;
  createdAt: string;
  /** "new seed", an engine change, and/or a short recipe-field diff against the parent. Null for a root. */
  summary: string | null;
  children: RollThreadNode[];
}

/**
 * Lineage of one roll. `ancestors` runs root → parent. Each ancestor's `children` are the
 * other branches off that node (the path toward `roll` is omitted). `children` is the
 * nested tree under the focused roll.
 */
export interface RollThread {
  rootId: string;
  ancestors: RollThreadNode[];
  roll: RollThreadNode;
  children: RollThreadNode[];
}

type ThreadSource = {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  parentRollId: string | null;
  createdAt: string;
  recipeJson: string;
};

/** One stored roll as the hosted feed shows it. Includes the revision canvas so thumbnails keep their aspect ratio. */
export interface RollFeedItem extends RollRow {
  canvasWidth: number;
  canvasHeight: number;
}

export interface RollFeedQuery {
  recipe?: string;
  starred?: boolean;
  /** Exact engine SemVer. Omitted or blank does not filter. */
  engine?: string;
  /** Case-insensitive contains match over recipe name, seed, and roll id. */
  q?: string;
  /** Opaque keyset cursor from a previous page. Invalid values throw StoreError. */
  cursor?: string;
  limit?: number;
}

export interface RollFeedPage {
  rolls: RollFeedItem[];
  nextCursor: string | null;
}

export const ROLL_FEED_DEFAULT_LIMIT = 24;
export const ROLL_FEED_MAX_LIMIT = 60;

/** One page of `list_rolls` rows. */
export interface RollRowPage {
  rolls: RollRow[];
  nextCursor: string | null;
}

export interface RollListQuery {
  recipe?: string;
  starred?: boolean;
  /** Opaque keyset cursor from a previous page. Invalid values throw StoreError. */
  cursor?: string;
  limit?: number;
}

export const ROLL_LIST_DEFAULT_LIMIT = 50;
export const ROLL_LIST_MAX_LIMIT = 200;

/** One page of `list_recipes` rows. */
export interface RecipeRow {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
}

export interface RecipePage {
  recipes: RecipeRow[];
  nextCursor: string | null;
}

export interface RecipeListQuery {
  /** Opaque keyset cursor from a previous page. Invalid values throw StoreError. */
  cursor?: string;
  limit?: number;
}

export const RECIPE_LIST_DEFAULT_LIMIT = 50;
export const RECIPE_LIST_MAX_LIMIT = 200;

function encodeKeysetCursor(timeKey: 'createdAt' | 'updatedAt', at: string, id: string): string {
  return Buffer.from(JSON.stringify({ [timeKey]: at, id }), 'utf8').toString('base64url');
}

function decodeKeysetCursor(
  cursor: string,
  timeKey: 'createdAt' | 'updatedAt',
  errorMessage: string
): { at: string; id: string } {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    const at = (parsed as Record<string, unknown> | null)?.[timeKey];
    const id = (parsed as { id?: unknown } | null)?.id;
    if (typeof at !== 'string' || at.length === 0 || typeof id !== 'string' || id.length === 0) {
      throw new Error('invalid');
    }
    return { at, id };
  } catch {
    throw new StoreError(errorMessage);
  }
}

export function encodeRollCursor(createdAt: string, id: string): string {
  return encodeKeysetCursor('createdAt', createdAt, id);
}

export function decodeRollCursor(cursor: string): { createdAt: string; id: string } {
  const { at, id } = decodeKeysetCursor(cursor, 'createdAt', 'invalid rolls cursor');
  return { createdAt: at, id };
}

export function encodeRecipeCursor(updatedAt: string, id: string): string {
  return encodeKeysetCursor('updatedAt', updatedAt, id);
}

export function decodeRecipeCursor(cursor: string): { updatedAt: string; id: string } {
  const { at, id } = decodeKeysetCursor(cursor, 'updatedAt', 'invalid recipes cursor');
  return { updatedAt: at, id };
}

const now = () => new Date().toISOString();

function clampFeedLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return ROLL_FEED_DEFAULT_LIMIT;
  return Math.min(ROLL_FEED_MAX_LIMIT, Math.max(1, Math.trunc(limit)));
}

function clampListLimit(limit: number | undefined, fallback: number, max: number): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.min(max, Math.max(1, Math.trunc(limit)));
}

function toFeedItem(row: {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  starred: boolean;
  pngWidth: number;
  canvasWidth: number | null;
  canvasHeight: number | null;
  createdAt: string;
  parentRollId: string | null;
}): RollFeedItem {
  return {
    id: row.id,
    recipe: row.recipe,
    revision: row.revision,
    seed: row.seed,
    engineVersion: row.engineVersion,
    itemCount: row.itemCount,
    starred: row.starred,
    pngWidth: row.pngWidth,
    canvasWidth: row.canvasWidth ?? row.pngWidth,
    canvasHeight: row.canvasHeight ?? row.pngWidth,
    createdAt: row.createdAt,
    parentRollId: row.parentRollId
  };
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
 */
export function openStore(path: string = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH): RecipeStore {
  const file = path === ':memory:' ? path : resolve(path);
  if (file !== ':memory:') {
    if (existsSync(file) && pendingMigrations(file) > 0) {
      copyFileSync(file, `${file}.bak-${now().replace(/[:.]/g, '-')}`);
    }
    mkdirSync(dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  sqlite.pragma('foreign_keys = ON');
  // Hosted deploys replicate with Litestream, which briefly holds write locks while it checkpoints.
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return new RecipeStore(db, sqlite);
}

export class RecipeStore {
  readonly auth: AuthStore;
  readonly artwork: ArtworkStore;
  readonly shares: ShareStore;
  readonly savedDesigns: SavedDesignStore;

  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly sqlite: Database.Database
  ) {
    this.auth = new AuthStore(db);
    this.artwork = new ArtworkStore(db);
    this.shares = new ShareStore(db);
    this.savedDesigns = new SavedDesignStore(db, this);
  }

  close(): void {
    this.sqlite.close();
  }

  /**
   * Validates and saves a recipe under its name. Saving identical JSON returns the latest revision
   * unchanged; anything else appends a new revision. Revisions are never rewritten.
   */
  saveRecipe(
    input: unknown,
    options: { name?: string; engineVersion?: string } = {}
  ): { revision: StoredRevision; created: boolean } {
    const recipe = parseRecipe(input);
    const name = options.name ?? recipe.name;
    if (!name) throw new StoreError('recipe needs a name: set "name" in the JSON or pass one when saving');
    const engineVersion = options.engineVersion ?? ENGINE_VERSION;
    assertReleasedEngine(engineVersion);
    if (engineAppliesItemBudget(engineVersion)) assertItemBudget(recipe);
    assertPngLimitsForEngine(recipe, engineVersion);
    assertFieldsForEngine(recipe, engineVersion);

    return this.db.transaction((tx) => {
      const existing = tx.select().from(recipes).where(eq(recipes.name, name)).get();
      const timestamp = now();
      const recipeId = existing?.id ?? randomUUID();
      if (!existing) {
        tx.insert(recipes).values({ id: recipeId, name, createdAt: timestamp, updatedAt: timestamp }).run();
      }

      const latest = tx
        .select()
        .from(recipeRevisions)
        .where(eq(recipeRevisions.recipeId, recipeId))
        .orderBy(desc(recipeRevisions.revision))
        .get();
      if (latest && isDeepStrictEqual(JSON.parse(latest.recipeJson), input)) {
        return { revision: this.toStored(name, latest), created: false };
      }

      const row = {
        id: randomUUID(),
        recipeId,
        revision: (latest?.revision ?? 0) + 1,
        recipeJson: JSON.stringify(input),
        engineVersion,
        createdAt: timestamp
      };
      tx.insert(recipeRevisions).values(row).run();
      tx.update(recipes).set({ updatedAt: timestamp }).where(eq(recipes.id, recipeId)).run();
      return {
        revision: {
          recipeId,
          name,
          revisionId: row.id,
          revision: row.revision,
          engineVersion,
          json: input,
          recipe
        },
        created: true
      };
    });
  }

  /**
   * Copy a revision's JSON onto a new revision pinned to `engineVersion`.
   * Same pin is a no-op. The original row is never rewritten.
   */
  upgradeRevision(
    ref: string,
    options: { revision?: number; engineVersion: string }
  ): { original: StoredRevision; revision: StoredRevision; created: boolean } {
    assertReleasedEngine(options.engineVersion);
    const original = this.getRevision(ref, options.revision);
    if (engineAppliesItemBudget(options.engineVersion)) assertItemBudget(original.recipe);
    assertPngLimitsForEngine(original.recipe, options.engineVersion);
    assertFieldsForEngine(original.recipe, options.engineVersion);
    return this.db.transaction((tx) => {
      const { revision, created } = this.copyRevisionAtEngine(tx, original, options.engineVersion);
      return { original, revision, created };
    });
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
    const original = this.getRollRow(input.rollId);
    const originalRevision = this.getRevision(original.recipe, original.revision);
    const sceneJson =
      input.scene !== undefined
        ? JSON.stringify(input.scene)
        : (input.sceneJson ?? this.readSceneJson(input.rollId) ?? null);
    return this.db.transaction((tx) => {
      const { revision, created } = this.copyRevisionAtEngine(tx, originalRevision, input.engineVersion);
      const id = randomUUID();
      this.assertParentLink(id, input.rollId, tx);
      tx.insert(rolls)
        .values({
          id,
          revisionId: revision.revisionId,
          seed: original.seed,
          engineVersion: input.engineVersion,
          itemCount: input.itemCount,
          png: input.png,
          pngWidth: input.pngWidth,
          sceneJson,
          parentRollId: input.rollId,
          createdAt: now()
        })
        .run();
      return {
        original,
        originalRevision,
        revision,
        createdRevision: created,
        roll: this.getRollRow(id, tx)
      };
    });
  }

  /**
   * Copy `original` onto a retained pin. Same pin or an existing row with identical JSON + pin is a
   * no-op. Never rewrites the original row.
   */
  private copyRevisionAtEngine(
    tx: StoreDb,
    original: StoredRevision,
    engineVersion: string
  ): { revision: StoredRevision; created: boolean } {
    if (original.engineVersion === engineVersion) {
      return { revision: original, created: false };
    }
    if (engineAppliesItemBudget(engineVersion)) assertItemBudget(original.recipe);
    assertPngLimitsForEngine(original.recipe, engineVersion);
    assertFieldsForEngine(original.recipe, engineVersion);
    const duplicate = tx
      .select()
      .from(recipeRevisions)
      .where(
        and(eq(recipeRevisions.recipeId, original.recipeId), eq(recipeRevisions.engineVersion, engineVersion))
      )
      .all()
      .find((row) => isDeepStrictEqual(JSON.parse(row.recipeJson), original.json));
    if (duplicate) return { revision: this.toStored(original.name, duplicate), created: false };

    const timestamp = now();
    const latest = tx
      .select()
      .from(recipeRevisions)
      .where(eq(recipeRevisions.recipeId, original.recipeId))
      .orderBy(desc(recipeRevisions.revision))
      .get();
    const row = {
      id: randomUUID(),
      recipeId: original.recipeId,
      revision: (latest?.revision ?? 0) + 1,
      recipeJson: JSON.stringify(original.json),
      engineVersion,
      createdAt: timestamp
    };
    tx.insert(recipeRevisions).values(row).run();
    tx.update(recipes).set({ updatedAt: timestamp }).where(eq(recipes.id, original.recipeId)).run();
    return {
      created: true,
      revision: {
        recipeId: original.recipeId,
        name: original.name,
        revisionId: row.id,
        revision: row.revision,
        engineVersion,
        json: original.json,
        recipe: parseRecipe(original.json)
      }
    };
  }

  /** Looks a recipe up by name or id; latest revision unless one is given. */
  getRevision(ref: string, revision?: number): StoredRevision {
    const recipe = this.db
      .select()
      .from(recipes)
      .where(or(eq(recipes.name, ref), eq(recipes.id, ref)))
      .get();
    if (!recipe) throw new StoreError(`no stored recipe named or with id "${ref}"`);

    const row = this.db
      .select()
      .from(recipeRevisions)
      .where(
        revision === undefined
          ? eq(recipeRevisions.recipeId, recipe.id)
          : and(eq(recipeRevisions.recipeId, recipe.id), eq(recipeRevisions.revision, revision))
      )
      .orderBy(desc(recipeRevisions.revision))
      .get();
    if (!row) throw new StoreError(`recipe "${recipe.name}" has no revision ${revision ?? ''}`.trim());
    return this.toStored(recipe.name, row);
  }

  listRecipes(): RecipeRow[] {
    return this.db
      .select({
        id: recipes.id,
        name: recipes.name,
        revision: sql<number>`max(${recipeRevisions.revision})`,
        updatedAt: recipes.updatedAt
      })
      .from(recipes)
      .innerJoin(recipeRevisions, eq(recipeRevisions.recipeId, recipes.id))
      .groupBy(recipes.id)
      .orderBy(desc(recipes.updatedAt))
      .all();
  }

  /**
   * Stored recipes most recently updated first, one page at a time. The cursor is an
   * opaque keyset (`updated_at`, `id`) so `list_recipes` can page over stdio and HTTP.
   */
  listRecipePage(options: RecipeListQuery = {}): RecipePage {
    const limit = clampListLimit(options.limit, RECIPE_LIST_DEFAULT_LIMIT, RECIPE_LIST_MAX_LIMIT);
    const cursor = options.cursor === undefined ? undefined : decodeRecipeCursor(options.cursor);
    const rows = this.db
      .select({
        id: recipes.id,
        name: recipes.name,
        revision: sql<number>`max(${recipeRevisions.revision})`,
        updatedAt: recipes.updatedAt
      })
      .from(recipes)
      .innerJoin(recipeRevisions, eq(recipeRevisions.recipeId, recipes.id))
      .where(
        cursor === undefined
          ? undefined
          : sql`(${recipes.updatedAt} < ${cursor.updatedAt} or (${recipes.updatedAt} = ${cursor.updatedAt} and ${recipes.id} < ${cursor.id}))`
      )
      .groupBy(recipes.id)
      .orderBy(desc(recipes.updatedAt), desc(recipes.id))
      .limit(limit + 1)
      .all();
    const recipesPage = rows.slice(0, limit);
    const last = recipesPage.at(-1);
    return {
      recipes: recipesPage,
      nextCursor: rows.length > limit && last ? encodeRecipeCursor(last.updatedAt, last.id) : null
    };
  }

  addRoll(input: {
    revisionId: string;
    seed: string;
    engineVersion: string;
    itemCount: number;
    png: Buffer;
    pngWidth: number;
    /** Resolved scene to persist beside the PNG (PAT-134). Serialized to `scene_json`. */
    scene?: Scene;
    sceneJson?: string | null;
    /** Child of this roll. Omit for a root. A new roll is inserted; the parent row is not changed. */
    parentRollId?: string | null;
    /** Omit to let the store assign an id. Tests pass one to prove a self-parent is rejected. */
    id?: string;
  }): RollRow {
    const id = input.id ?? randomUUID();
    const parentRollId = input.parentRollId ?? null;
    if (parentRollId !== null) this.assertParentLink(id, parentRollId);
    const sceneJson = input.scene !== undefined ? JSON.stringify(input.scene) : (input.sceneJson ?? null);
    this.db
      .insert(rolls)
      .values({
        id,
        revisionId: input.revisionId,
        seed: input.seed,
        engineVersion: input.engineVersion,
        itemCount: input.itemCount,
        png: input.png,
        pngWidth: input.pngWidth,
        sceneJson,
        parentRollId,
        createdAt: now()
      })
      .run();
    return this.getRollRow(id);
  }

  /**
   * Walk up to the root, then load every descendant. Children under each parent are newest-first.
   * Does not change pins, seeds, or recipe rows.
   */
  getRollThread(rollId: string): RollThread {
    const focused = this.threadRow(rollId);
    if (!focused) throw new StoreError(`no roll with id "${rollId}"`);

    const ancestorRows: ThreadSource[] = [];
    const seen = new Set<string>([focused.id]);
    let parentId = focused.parentRollId;
    while (parentId) {
      if (seen.has(parentId)) {
        throw new StoreError(`roll "${rollId}" is in a cycle through "${parentId}"`);
      }
      const parent = this.threadRow(parentId);
      if (!parent) throw new StoreError(`roll "${rollId}" has a missing ancestor "${parentId}"`);
      seen.add(parent.id);
      ancestorRows.push(parent);
      parentId = parent.parentRollId;
    }
    ancestorRows.reverse();
    const root = ancestorRows[0] ?? focused;

    const links = this.db.select({ id: rolls.id, parentRollId: rolls.parentRollId }).from(rolls).all();
    const childrenOf = new Map<string, string[]>();
    for (const link of links) {
      if (!link.parentRollId) continue;
      const list = childrenOf.get(link.parentRollId) ?? [];
      list.push(link.id);
      childrenOf.set(link.parentRollId, list);
    }

    const memberIds: string[] = [];
    const walked = new Set<string>();
    const queue = [root.id];
    while (queue.length > 0) {
      const id = queue.pop();
      if (!id || walked.has(id)) continue;
      walked.add(id);
      memberIds.push(id);
      for (const childId of childrenOf.get(id) ?? []) queue.push(childId);
    }

    const rows = this.threadQuery().where(inArray(rolls.id, memberIds)).all();
    const byId = new Map(rows.map((row) => [row.id, row]));

    const orderedChildIds = (id: string) =>
      (childrenOf.get(id) ?? [])
        .map((childId) => byId.get(childId))
        .filter((row): row is ThreadSource => row !== undefined)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
        .map((row) => row.id);

    const node = (id: string, skip: string | undefined, stack: Set<string>): RollThreadNode => {
      if (stack.has(id)) throw new StoreError(`roll "${rollId}" is in a cycle through "${id}"`);
      const row = byId.get(id);
      if (!row) throw new StoreError(`no roll with id "${id}"`);
      const parent = row.parentRollId ? byId.get(row.parentRollId) : undefined;
      const next = new Set(stack);
      next.add(id);
      let recipe: unknown = null;
      let parentRecipe: unknown = null;
      try {
        recipe = JSON.parse(row.recipeJson);
        parentRecipe = parent ? JSON.parse(parent.recipeJson) : null;
      } catch {
        recipe = null;
        parentRecipe = null;
      }
      return {
        id: row.id,
        recipe: row.recipe,
        revision: row.revision,
        seed: row.seed,
        engineVersion: row.engineVersion,
        parentRollId: row.parentRollId,
        createdAt: row.createdAt,
        summary: summarizeRollChange(
          { seed: row.seed, engineVersion: row.engineVersion, recipe },
          parent ? { seed: parent.seed, engineVersion: parent.engineVersion, recipe: parentRecipe } : null
        ),
        children: orderedChildIds(id)
          .filter((childId) => childId !== skip)
          .map((childId) => node(childId, undefined, next))
      };
    };

    const path = [...ancestorRows.map((row) => row.id), focused.id];
    const focusedNode = node(focused.id, undefined, new Set());
    return {
      rootId: root.id,
      ancestors: ancestorRows.map((row, index) => node(row.id, path[index + 1], new Set())),
      roll: { ...focusedNode, children: [] },
      children: focusedNode.children
    };
  }

  listRolls(options: Omit<RollListQuery, 'cursor'> = {}): RollRow[] {
    return this.listRollPage(options).rolls;
  }

  /**
   * Newest stored rolls first, one page at a time. The cursor is the same opaque keyset
   * (`created_at`, `id`) as the hosted roll feed.
   */
  listRollPage(options: RollListQuery = {}): RollRowPage {
    const limit = clampListLimit(options.limit, ROLL_LIST_DEFAULT_LIMIT, ROLL_LIST_MAX_LIMIT);
    const cursor = options.cursor === undefined ? undefined : decodeRollCursor(options.cursor);
    const filters = [
      options.recipe === undefined
        ? undefined
        : or(eq(recipes.name, options.recipe), eq(recipes.id, options.recipe)),
      options.starred === undefined ? undefined : eq(rolls.starred, options.starred),
      cursor === undefined
        ? undefined
        : sql`(${rolls.createdAt} < ${cursor.createdAt} or (${rolls.createdAt} = ${cursor.createdAt} and ${rolls.id} < ${cursor.id}))`
    ].filter((filter) => filter !== undefined);
    const rows = this.rollQuery()
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(rolls.createdAt), desc(rolls.id))
      .limit(limit + 1)
      .all();
    const rollsPage = rows.slice(0, limit);
    const last = rollsPage.at(-1);
    return {
      rolls: rollsPage,
      nextCursor: rows.length > limit && last ? encodeRollCursor(last.createdAt, last.id) : null
    };
  }

  /**
   * Newest stored rolls first, one page at a time. The cursor is an opaque keyset
   * (`created_at`, `id`) so a later MCP cursor can use the same contract.
   */
  listRollFeed(options: RollFeedQuery = {}): RollFeedPage {
    const limit = clampFeedLimit(options.limit);
    const cursor = options.cursor === undefined ? undefined : decodeRollCursor(options.cursor);
    const needle = options.q?.trim().toLowerCase();
    const engine = options.engine?.trim();
    const filters = [
      options.recipe === undefined || options.recipe === ''
        ? undefined
        : or(eq(recipes.name, options.recipe), eq(recipes.id, options.recipe)),
      options.starred === undefined ? undefined : eq(rolls.starred, options.starred),
      engine === undefined || engine === '' ? undefined : eq(rolls.engineVersion, engine),
      needle === undefined || needle === ''
        ? undefined
        : sql`(instr(lower(${recipes.name}), ${needle}) > 0 or instr(lower(${rolls.seed}), ${needle}) > 0 or instr(lower(${rolls.id}), ${needle}) > 0)`,
      cursor === undefined
        ? undefined
        : sql`(${rolls.createdAt} < ${cursor.createdAt} or (${rolls.createdAt} = ${cursor.createdAt} and ${rolls.id} < ${cursor.id}))`
    ].filter((filter) => filter !== undefined);
    const rows = this.feedQuery()
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(rolls.createdAt), desc(rolls.id))
      .limit(limit + 1)
      .all()
      .map(toFeedItem);
    const rollsPage = rows.slice(0, limit);
    const last = rollsPage.at(-1);
    return {
      rolls: rollsPage,
      nextCursor: rows.length > limit && last ? encodeRollCursor(last.createdAt, last.id) : null
    };
  }

  getRollFeed(rollId: string): RollFeedItem {
    const row = this.feedQuery().where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return toFeedItem(row);
  }

  /** Exact engine SemVers that appear on stored rolls, sorted. */
  listRollEngines(): string[] {
    return this.db
      .selectDistinct({ engineVersion: rolls.engineVersion })
      .from(rolls)
      .orderBy(rolls.engineVersion)
      .all()
      .map((row) => row.engineVersion);
  }

  setStarred(rollId: string, starred: boolean): RollRow {
    const result = this.db.update(rolls).set({ starred }).where(eq(rolls.id, rollId)).run();
    if (result.changes === 0) throw new StoreError(`no roll with id "${rollId}"`);
    return this.getRollRow(rollId);
  }

  getRollPng(rollId: string): { roll: RollRow; png: Buffer } {
    const row = this.db.select({ png: rolls.png }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return { roll: this.getRollRow(rollId), png: row.png };
  }

  private getRollRow(rollId: string, db: StoreDb = this.db): RollRow {
    const row = this.rollQuery(db).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return row;
  }

  private feedQuery(db: StoreDb = this.db) {
    return db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        itemCount: rolls.itemCount,
        starred: rolls.starred,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        createdAt: rolls.createdAt,
        parentRollId: rolls.parentRollId
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }

  private rollQuery(db: StoreDb = this.db) {
    // Intentionally omit scene_json: list/CLI JSON lines must stay small (PAT-134).
    return db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        itemCount: rolls.itemCount,
        starred: rolls.starred,
        pngWidth: rolls.pngWidth,
        createdAt: rolls.createdAt,
        parentRollId: rolls.parentRollId
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }

  private readSceneJson(rollId: string, db: StoreDb = this.db): string | null {
    const row = db.select({ sceneJson: rolls.sceneJson }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (row == null || row.sceneJson == null || row.sceneJson === '') return null;
    return row.sceneJson;
  }

  /** Parsed resolved scene when the roll was saved with one; throws for a missing roll. */
  getRollScene(rollId: string): Scene | null {
    const row = this.db.select({ sceneJson: rolls.sceneJson }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (row == null) throw new StoreError(`no roll with id "${rollId}"`);
    if (row.sceneJson == null || row.sceneJson === '') return null;
    return JSON.parse(row.sceneJson) as Scene;
  }

  /** Reject a missing parent, a self-parent, and a cycle. Does not insert. */
  private assertParentLink(rollId: string, parentRollId: string, db: StoreDb = this.db): void {
    if (parentRollId === rollId) {
      throw new StoreError(`roll "${rollId}" cannot be its own parent`, 400);
    }
    const seen = new Set<string>([rollId]);
    let current: string | null = parentRollId;
    let first = true;
    while (current !== null) {
      if (seen.has(current)) {
        throw new StoreError(
          `parent roll "${parentRollId}" would cycle; "${current}" is already in the thread`,
          400
        );
      }
      seen.add(current);
      const row = db
        .select({ id: rolls.id, parentRollId: rolls.parentRollId })
        .from(rolls)
        .where(eq(rolls.id, current))
        .get();
      if (!row) {
        throw new StoreError(
          first
            ? `no parent roll with id "${parentRollId}"`
            : `parent roll "${parentRollId}" has a missing ancestor "${current}"`
        );
      }
      first = false;
      current = row.parentRollId;
    }
  }

  private threadRow(rollId: string): ThreadSource | undefined {
    return this.threadQuery().where(eq(rolls.id, rollId)).get();
  }

  private threadQuery(db: StoreDb = this.db) {
    return db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        parentRollId: rolls.parentRollId,
        createdAt: rolls.createdAt,
        recipeJson: recipeRevisions.recipeJson
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }

  private toStored(name: string, row: typeof recipeRevisions.$inferSelect): StoredRevision {
    const json: unknown = JSON.parse(row.recipeJson);
    return {
      recipeId: row.recipeId,
      name,
      revisionId: row.id,
      revision: row.revision,
      engineVersion: row.engineVersion,
      json,
      recipe: parseRecipe(json)
    };
  }
}
