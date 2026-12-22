import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, getTableColumns, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { Scene } from '../scene.js';
import { summarizeRollChange } from './roll-thread-summary.js';
import type * as schema from './schema.js';
import { batches, recipeRevisions, recipes, rolls } from './schema.js';
import { clampListLimit, decodeKeysetCursor, encodeKeysetCursor } from './store-cursors.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

export type Batch = typeof batches.$inferSelect;
export type CreateBatchInput = Omit<typeof batches.$inferInsert, 'id' | 'createdAt'>;
export type TriageStatus = NonNullable<typeof rolls.$inferSelect.triageStatus>;
export type IncludeTriage = 'all' | 'with-rejected' | TriageStatus[];
export type BatchRollQuery = { cursor?: string; limit?: number; triage?: TriageStatus };
export function rollVisibility(include?: IncludeTriage) {
  if (include === 'all') return undefined;
  if (include === 'with-rejected')
    return or(isNull(rolls.triageStatus), inArray(rolls.triageStatus, ['kept', 'rejected']));
  return include
    ? inArray(rolls.triageStatus, include)
    : or(isNull(rolls.triageStatus), eq(rolls.triageStatus, 'kept'));
}
type RollMetadata = Pick<typeof rolls.$inferSelect, 'batchId' | 'paramDiff' | 'triageStatus'>;
export interface RollRow extends RollMetadata {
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
  includeTriage?: IncludeTriage;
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
  includeTriage?: IncludeTriage;
  recipe?: string;
  starred?: boolean;
  /** Opaque keyset cursor from a previous page. Invalid values throw StoreError. */
  cursor?: string;
  limit?: number;
}

export const ROLL_LIST_DEFAULT_LIMIT = 50;
export const ROLL_LIST_MAX_LIMIT = 200;

export function encodeRollCursor(createdAt: string, id: string): string {
  return encodeKeysetCursor('createdAt', createdAt, id);
}

export function decodeRollCursor(cursor: string): { createdAt: string; id: string } {
  const { at, id } = decodeKeysetCursor(cursor, 'createdAt', 'invalid rolls cursor');
  return { createdAt: at, id };
}

function clampFeedLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return ROLL_FEED_DEFAULT_LIMIT;
  return Math.min(ROLL_FEED_MAX_LIMIT, Math.max(1, Math.trunc(limit)));
}

function toFeedItem(
  row: RollMetadata & {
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
  }
): RollFeedItem {
  return {
    id: row.id,
    batchId: row.batchId,
    paramDiff: row.paramDiff,
    triageStatus: row.triageStatus,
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

const now = () => new Date().toISOString();

/**
 * Roll feed, threads, starring, and render-cache (PNG / scene JSON) queries.
 */
export class RollStore {
  constructor(private readonly db: StoreDb) {}

  createBatch(input: CreateBatchInput) {
    return this.db
      .insert(batches)
      .values({ ...input, id: randomUUID(), createdAt: now() })
      .returning()
      .get();
  }
  getBatch(id: string) {
    const batch = this.db.select().from(batches).where(eq(batches.id, id)).get();
    if (!batch) throw new StoreError('No batch with id ' + id);
    return batch;
  }
  listBatches({ id, cursor, limit }: { id?: string; cursor?: string; limit?: number } = {}) {
    const after = cursor ? decodeRollCursor(cursor) : undefined;
    const tally = (status: TriageStatus) =>
      sql<number>`count(*) filter (where ${rolls.triageStatus} = ${status})`;
    return this.db
      .select({
        ...getTableColumns(batches),
        counts: {
          total: count(rolls.id),
          unreviewed: tally('unreviewed'),
          kept: tally('kept'),
          rejected: tally('rejected')
        }
      })
      .from(batches)
      .leftJoin(rolls, eq(rolls.batchId, batches.id))
      .where(
        and(
          id ? eq(batches.id, id) : undefined,
          after ? sql`(${batches.createdAt}, ${batches.id}) < (${after.createdAt}, ${after.id})` : undefined
        )
      )
      .groupBy(batches.id)
      .orderBy(desc(batches.createdAt), desc(batches.id))
      .limit(limit ?? -1)
      .all();
  }
  listBatchRolls(batchId: string, { triage, ...page }: BatchRollQuery = {}) {
    return this.rollPage({ ...page, includeTriage: triage ? [triage] : 'all' }, this.feedQuery(), batchId);
  }
  setTriageStatus(rollId: string, status: TriageStatus | null) {
    if (!this.updateTriage(eq(rolls.id, rollId), status)) throw new StoreError('No roll with id ' + rollId);
    return this.getRollRow(rollId);
  }
  setTriageStatusMany(rollIds: string[], status: TriageStatus, batchId?: string, starred?: boolean) {
    if (batchId) {
      const ids = [...new Set(rollIds)];
      const matches = this.db
        .select({ id: rolls.id })
        .from(rolls)
        .where(and(eq(rolls.batchId, batchId), inArray(rolls.id, ids)))
        .all();
      if (matches.length !== ids.length) throw new StoreError('Roll outside batch', 400);
    }
    return this.updateTriage(inArray(rolls.id, rollIds), status, starred);
  }
  rejectUnreviewedInBatch(batchId: string) {
    return this.updateTriage(
      sql`${rolls.batchId} = ${batchId} and ${rolls.triageStatus} = 'unreviewed'`,
      'rejected'
    );
  }
  keepStarredRejectRestInBatch(batchId: string) {
    return this.updateTriage(
      eq(rolls.batchId, batchId),
      sql`case when ${rolls.starred} then 'kept' else 'rejected' end`
    );
  }
  private updateTriage(where: SQL, status: TriageStatus | null | SQL, starred?: boolean) {
    try {
      return this.db.update(rolls).set({ triageStatus: status, starred }).where(where).run().changes;
    } catch (error) {
      if (error instanceof Error && error.message.includes('Cannot reject a roll'))
        throw new StoreError(error.message, 409);
      throw error;
    }
  }
  addRoll(
    input: Partial<RollMetadata> & {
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
    }
  ): RollRow {
    const id = input.id ?? randomUUID();
    const parentRollId = input.parentRollId ?? null;
    if (parentRollId !== null) this.assertParentLink(id, parentRollId);
    const sceneJson = input.scene !== undefined ? JSON.stringify(input.scene) : (input.sceneJson ?? null);
    this.insertRollRow(this.db, { ...input, id, parentRollId, sceneJson });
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
    return this.rollPage(options, this.rollQuery());
  }
  private rollPage<T extends RollRow>(
    options: RollListQuery,
    query: {
      where(filter: SQL | undefined): { orderBy(...columns: SQL[]): { limit(n: number): { all(): T[] } } };
    },
    batchId?: string
  ) {
    const limit = clampListLimit(
      options.limit,
      ROLL_LIST_DEFAULT_LIMIT,
      batchId === undefined ? ROLL_LIST_MAX_LIMIT : 500
    );
    const cursor = options.cursor === undefined ? undefined : decodeRollCursor(options.cursor);
    const filters = [
      batchId === undefined ? undefined : eq(rolls.batchId, batchId),
      rollVisibility(options.includeTriage),
      options.recipe === undefined
        ? undefined
        : or(eq(recipes.name, options.recipe), eq(recipes.id, options.recipe)),
      options.starred === undefined ? undefined : eq(rolls.starred, options.starred),
      cursor === undefined
        ? undefined
        : sql`(${rolls.createdAt} < ${cursor.createdAt} or (${rolls.createdAt} = ${cursor.createdAt} and ${rolls.id} < ${cursor.id}))`
    ].filter((filter) => filter !== undefined);
    const rows = query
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
      rollVisibility(options.includeTriage),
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
    const result = this.db
      .update(rolls)
      .set({
        starred,
        triageStatus: starred
          ? sql`case when ${rolls.triageStatus} is null then null else 'kept' end`
          : undefined
      })
      .where(eq(rolls.id, rollId))
      .run();
    if (result.changes === 0) throw new StoreError(`no roll with id "${rollId}"`);
    return this.getRollRow(rollId);
  }

  getRollPng(rollId: string): { roll: RollRow; png: Buffer } {
    const row = this.db.select({ png: rolls.png }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return { roll: this.getRollRow(rollId), png: row.png };
  }

  getRollRow(rollId: string, db: StoreDb = this.db): RollRow {
    const row = this.rollQuery(db).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return row;
  }

  readSceneJson(rollId: string, db: StoreDb = this.db): string | null {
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
  assertParentLink(rollId: string, parentRollId: string, db: StoreDb = this.db): void {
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

  insertRollRow(
    tx: StoreDb,
    values: Partial<RollMetadata> & {
      id: string;
      revisionId: string;
      seed: string;
      engineVersion: string;
      itemCount: number;
      png: Buffer;
      pngWidth: number;
      sceneJson: string | null;
      parentRollId: string | null;
    }
  ): void {
    tx.insert(rolls)
      .values({
        ...values,
        triageStatus: values.triageStatus ?? (values.batchId != null ? 'unreviewed' : null),
        createdAt: now()
      })
      .run();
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
        batchId: rolls.batchId,
        paramDiff: rolls.paramDiff,
        triageStatus: rolls.triageStatus,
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
        batchId: rolls.batchId,
        paramDiff: rolls.paramDiff,
        triageStatus: rolls.triageStatus,
        createdAt: rolls.createdAt,
        parentRollId: rolls.parentRollId
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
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
}
