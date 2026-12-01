import { randomUUID } from 'node:crypto';
import { and, count, eq, ne } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { z } from 'zod';
import { hexColor } from '../recipe/schema-v1.js';
import type * as schema from './schema.js';
import { recipes, savedDesignLinks, savedDesigns } from './schema.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

/** Saved-design kinds. v1 implements only `palette`; later kinds share the same store. */
export const SAVED_DESIGN_KINDS = ['palette'] as const;
export type SavedDesignKind = (typeof SAVED_DESIGN_KINDS)[number];

export const PALETTE_NAME_MAX = 80;
export const PALETTE_COLORS_MAX = 64;

const paletteNameSchema = z
  .string()
  .trim()
  .min(1, 'palette name is required')
  .max(PALETTE_NAME_MAX, `palette name must be ${PALETTE_NAME_MAX} characters or fewer`);

const paletteColorsSchema = z
  .array(hexColor)
  .min(1, 'palette needs at least one #rrggbb color')
  .max(PALETTE_COLORS_MAX, `palette may have at most ${PALETTE_COLORS_MAX} colors`);

const paletteBodySchema = z.strictObject({ colors: paletteColorsSchema });

export type PaletteApplyMode = 'copy' | 'link';

export interface PaletteRow {
  id: string;
  kind: 'palette';
  name: string;
  colors: string[];
  createdAt: string;
  updatedAt: string;
  /** Recipe layers currently linked live to this palette. */
  linkCount: number;
}

export interface PaletteLinkRow {
  recipeId: string;
  recipeName: string;
  layerIndex: number;
}

export interface ApplyPaletteResult {
  palette: PaletteRow;
  recipe: string;
  recipeId: string;
  layerIndex: number;
  mode: PaletteApplyMode;
  revision: number;
  engineVersion: string;
  created: boolean;
  colors: string[];
}

/** Minimal recipe-store surface used when applying or propagating palette colors. */
export interface PaletteRecipeBridge {
  getRevision(
    ref: string,
    revision?: number
  ): {
    recipeId: string;
    name: string;
    revision: number;
    engineVersion: string;
    json: unknown;
  };
  saveRecipe(
    input: unknown,
    options?: { name?: string; engineVersion?: string }
  ): {
    revision: {
      recipeId: string;
      name: string;
      revision: number;
      engineVersion: string;
    };
    created: boolean;
  };
}

function now(): string {
  return new Date().toISOString();
}

function parsePaletteBody(body: unknown): string[] {
  const parsed = paletteBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new StoreError(`invalid palette body: ${parsed.error.issues[0]?.message ?? 'bad JSON'}`, 400);
  }
  return parsed.data.colors;
}

function parsePaletteName(name: unknown): string {
  const parsed = paletteNameSchema.safeParse(name);
  if (!parsed.success) {
    throw new StoreError(parsed.error.issues[0]?.message ?? 'invalid palette name', 400);
  }
  return parsed.data;
}

function parsePaletteColors(colors: unknown): string[] {
  const parsed = paletteColorsSchema.safeParse(colors);
  if (!parsed.success) {
    throw new StoreError(parsed.error.issues[0]?.message ?? 'invalid palette colors', 400);
  }
  return parsed.data;
}

/** Write `colors` onto `layers[layerIndex].designs.palette` without touching other fields. */
export function withLayerPalette(recipeJson: unknown, layerIndex: number, colors: string[]): unknown {
  if (!Number.isInteger(layerIndex) || layerIndex < 0) {
    throw new StoreError(`layer index must be a non-negative integer`, 400);
  }
  if (!recipeJson || typeof recipeJson !== 'object' || Array.isArray(recipeJson)) {
    throw new StoreError('recipe JSON must be an object', 400);
  }
  const clone = structuredClone(recipeJson) as { layers?: unknown };
  if (!Array.isArray(clone.layers) || layerIndex >= clone.layers.length) {
    throw new StoreError(`recipe has no layer at index ${layerIndex}`, 400);
  }
  const layer = clone.layers[layerIndex];
  if (!layer || typeof layer !== 'object' || Array.isArray(layer)) {
    throw new StoreError(`recipe layer ${layerIndex} is invalid`, 400);
  }
  const designs = (layer as { designs?: unknown }).designs;
  if (!designs || typeof designs !== 'object' || Array.isArray(designs)) {
    throw new StoreError(`recipe layer ${layerIndex} has no designs`, 400);
  }
  (designs as { palette: string[] }).palette = [...colors];
  return clone;
}

/**
 * Named palettes and (later) other saved-design kinds. Live links stay outside the recipe schema
 * so rolls keep snapshotted hex lists and never rewrite.
 */
export class SavedDesignStore {
  constructor(
    private readonly db: StoreDb,
    private readonly recipes: PaletteRecipeBridge
  ) {}

  listPalettes(): PaletteRow[] {
    const rows = this.db
      .select()
      .from(savedDesigns)
      .where(eq(savedDesigns.kind, 'palette'))
      .orderBy(savedDesigns.name)
      .all();
    return rows.map((row) => this.toPaletteRow(row));
  }

  getPalette(ref: string): PaletteRow {
    return this.toPaletteRow(this.findPalette(ref));
  }

  listPaletteLinks(ref: string): PaletteLinkRow[] {
    const palette = this.findPalette(ref);
    return this.db
      .select({
        recipeId: savedDesignLinks.recipeId,
        recipeName: recipes.name,
        layerIndex: savedDesignLinks.layerIndex
      })
      .from(savedDesignLinks)
      .innerJoin(recipes, eq(recipes.id, savedDesignLinks.recipeId))
      .where(eq(savedDesignLinks.savedDesignId, palette.id))
      .orderBy(recipes.name, savedDesignLinks.layerIndex)
      .all();
  }

  /**
   * Create or overwrite a named palette. Overwrite propagates new colors into every live-linked
   * recipe as a new revision (existing rolls stay on their old revisions).
   */
  savePalette(input: { name: string; colors: string[] }): {
    palette: PaletteRow;
    created: boolean;
    propagated: ApplyPaletteResult[];
  } {
    const name = parsePaletteName(input.name);
    const colors = parsePaletteColors(input.colors);
    const existing = this.db
      .select()
      .from(savedDesigns)
      .where(and(eq(savedDesigns.kind, 'palette'), eq(savedDesigns.name, name)))
      .get();
    const timestamp = now();
    if (!existing) {
      const id = randomUUID();
      this.db
        .insert(savedDesigns)
        .values({
          id,
          kind: 'palette',
          name,
          body: { colors },
          createdAt: timestamp,
          updatedAt: timestamp
        })
        .run();
      return { palette: this.getPalette(id), created: true, propagated: [] };
    }

    this.db
      .update(savedDesigns)
      .set({ body: { colors }, updatedAt: timestamp })
      .where(eq(savedDesigns.id, existing.id))
      .run();
    const propagated = this.propagateLinked(existing.id, colors);
    return { palette: this.getPalette(existing.id), created: false, propagated };
  }

  renamePalette(ref: string, newNameInput: string): PaletteRow {
    const palette = this.findPalette(ref);
    const newName = parsePaletteName(newNameInput);
    if (newName !== palette.name) {
      const clash = this.db
        .select({ id: savedDesigns.id })
        .from(savedDesigns)
        .where(
          and(
            eq(savedDesigns.kind, 'palette'),
            eq(savedDesigns.name, newName),
            ne(savedDesigns.id, palette.id)
          )
        )
        .get();
      if (clash) throw new StoreError(`a palette named "${newName}" already exists`, 400);
      this.db
        .update(savedDesigns)
        .set({ name: newName, updatedAt: now() })
        .where(eq(savedDesigns.id, palette.id))
        .run();
    }
    return this.getPalette(palette.id);
  }

  /** Delete the palette and its live links. Linked recipes keep their last snapshotted colors. */
  deletePalette(ref: string): void {
    const palette = this.findPalette(ref);
    this.db.delete(savedDesigns).where(eq(savedDesigns.id, palette.id)).run();
  }

  /**
   * Copy palette colors into a stored recipe layer. `copy` (default) clears any live link for that
   * layer; `link` keeps a live reference so later palette edits can push new revisions.
   */
  applyPalette(input: {
    palette: string;
    recipe: string;
    layerIndex: number;
    mode?: PaletteApplyMode;
  }): ApplyPaletteResult {
    const mode: PaletteApplyMode = input.mode === 'link' ? 'link' : 'copy';
    if (!Number.isInteger(input.layerIndex) || input.layerIndex < 0) {
      throw new StoreError('layer index must be a non-negative integer', 400);
    }
    const palette = this.findPalette(input.palette);
    const colors = parsePaletteBody(palette.body);
    const stored = this.recipes.getRevision(input.recipe);
    const nextJson = withLayerPalette(stored.json, input.layerIndex, colors);
    const { revision, created } = this.recipes.saveRecipe(nextJson, {
      name: stored.name,
      engineVersion: stored.engineVersion
    });

    if (mode === 'link') {
      this.upsertLink(palette.id, revision.recipeId, input.layerIndex);
    } else {
      this.clearLink(revision.recipeId, input.layerIndex);
    }

    return {
      palette: this.getPalette(palette.id),
      recipe: revision.name,
      recipeId: revision.recipeId,
      layerIndex: input.layerIndex,
      mode,
      revision: revision.revision,
      engineVersion: revision.engineVersion,
      created,
      colors
    };
  }

  private propagateLinked(savedDesignId: string, colors: string[]): ApplyPaletteResult[] {
    const links = this.db
      .select({
        recipeId: savedDesignLinks.recipeId,
        recipeName: recipes.name,
        layerIndex: savedDesignLinks.layerIndex
      })
      .from(savedDesignLinks)
      .innerJoin(recipes, eq(recipes.id, savedDesignLinks.recipeId))
      .where(eq(savedDesignLinks.savedDesignId, savedDesignId))
      .all();

    const results: ApplyPaletteResult[] = [];
    for (const link of links) {
      const stored = this.recipes.getRevision(link.recipeId);
      const nextJson = withLayerPalette(stored.json, link.layerIndex, colors);
      const { revision, created } = this.recipes.saveRecipe(nextJson, {
        name: stored.name,
        engineVersion: stored.engineVersion
      });
      results.push({
        palette: this.getPalette(savedDesignId),
        recipe: revision.name,
        recipeId: revision.recipeId,
        layerIndex: link.layerIndex,
        mode: 'link',
        revision: revision.revision,
        engineVersion: revision.engineVersion,
        created,
        colors
      });
    }
    return results;
  }

  private upsertLink(savedDesignId: string, recipeId: string, layerIndex: number): void {
    const existing = this.db
      .select()
      .from(savedDesignLinks)
      .where(and(eq(savedDesignLinks.recipeId, recipeId), eq(savedDesignLinks.layerIndex, layerIndex)))
      .get();
    if (existing) {
      this.db
        .update(savedDesignLinks)
        .set({ savedDesignId })
        .where(and(eq(savedDesignLinks.recipeId, recipeId), eq(savedDesignLinks.layerIndex, layerIndex)))
        .run();
      return;
    }
    this.db.insert(savedDesignLinks).values({ savedDesignId, recipeId, layerIndex }).run();
  }

  private clearLink(recipeId: string, layerIndex: number): void {
    this.db
      .delete(savedDesignLinks)
      .where(and(eq(savedDesignLinks.recipeId, recipeId), eq(savedDesignLinks.layerIndex, layerIndex)))
      .run();
  }

  private findPalette(ref: string) {
    const trimmed = ref.trim();
    if (!trimmed) throw new StoreError('palette name or id is required', 400);
    const byId = this.db
      .select()
      .from(savedDesigns)
      .where(and(eq(savedDesigns.id, trimmed), eq(savedDesigns.kind, 'palette')))
      .get();
    if (byId) return byId;
    const byName = this.db
      .select()
      .from(savedDesigns)
      .where(and(eq(savedDesigns.kind, 'palette'), eq(savedDesigns.name, trimmed)))
      .get();
    if (byName) return byName;
    throw new StoreError(`no palette named or with id "${trimmed}"`);
  }

  private toPaletteRow(row: typeof savedDesigns.$inferSelect): PaletteRow {
    const linkCount =
      this.db
        .select({ n: count() })
        .from(savedDesignLinks)
        .where(eq(savedDesignLinks.savedDesignId, row.id))
        .get()?.n ?? 0;
    return {
      id: row.id,
      kind: 'palette',
      name: row.name,
      colors: parsePaletteBody(row.body),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      linkCount
    };
  }
}
