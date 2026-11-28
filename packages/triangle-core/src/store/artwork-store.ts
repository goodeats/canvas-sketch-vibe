import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type * as schema from './schema.js';
import {
  artworkVariants,
  collectionRolls,
  collections,
  offerRolls,
  offers,
  publications,
  recipeRevisions,
  recipes,
  rolls
} from './schema.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

export interface ArtworkVariantRow {
  id: string;
  rollId: string;
  label: string;
  pixelWidth: number;
  pixelHeight: number;
  aspectRatio: string;
  printSize: string;
  dpi: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArtworkVariantInput {
  label?: string;
  pixelWidth: number;
  pixelHeight: number;
  aspectRatio?: string;
  printSize?: string;
  dpi?: number | null;
}

export interface ArtworkCollectionRow {
  id: string;
  name: string;
  description: string;
  tags: string[];
}

export interface ArtworkOfferRow {
  id: string;
  name: string;
  format: 'digital' | 'physical';
  license: 'personal' | 'commercial';
  basePriceCents: number | null;
  currency: string;
}

export interface ArtworkPublicationRow {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  status: 'draft' | 'live' | 'paused' | 'removed';
  url: string | null;
  publishedAt: string | null;
  priceCents: number | null;
  netCents: number | null;
}

/** A roll as the sell-side catalog shows it. Identity fields come from the roll row, never a copy. */
export interface ArtworkRow {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  curationNotes: string;
  createdAt: string;
  variants: ArtworkVariantRow[];
}

/** One roll plus the provenance and selling rows that reference it. */
export interface ArtworkDetailRow extends ArtworkRow {
  /** Recipe JSON exactly as saved; provenance for the roll. */
  recipeJson: unknown;
  collections: ArtworkCollectionRow[];
  offers: ArtworkOfferRow[];
  publications: ArtworkPublicationRow[];
}

const now = () => new Date().toISOString();

const listMaxLimit = 500;

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit)) return listMaxLimit;
  return Math.min(listMaxLimit, Math.max(1, Math.trunc(limit)));
}

function variantRows(db: StoreDb, rollIds: string[]): ArtworkVariantRow[] {
  if (rollIds.length === 0) return [];
  return db
    .select()
    .from(artworkVariants)
    .where(inArray(artworkVariants.rollId, rollIds))
    .orderBy(desc(artworkVariants.createdAt), desc(artworkVariants.id))
    .all();
}

/** Studio selling tables. A roll is the artwork; these rows only reference `rolls.id`. */
export class ArtworkStore {
  constructor(private readonly db: StoreDb) {}

  /** Newest rolls first. Variants are attached so the catalog can summarize them. */
  listArtworks(options: { limit?: number } = {}): ArtworkRow[] {
    const query = this.baseQuery().orderBy(desc(rolls.createdAt), desc(rolls.id));
    const rows = (options.limit === undefined ? query : query.limit(clampLimit(options.limit))).all();
    const byRoll = new Map<string, ArtworkVariantRow[]>();
    for (const variant of variantRows(
      this.db,
      rows.map((row) => row.id)
    )) {
      const list = byRoll.get(variant.rollId) ?? [];
      list.push(variant);
      byRoll.set(variant.rollId, list);
    }
    return rows.map((row) => ({
      ...row,
      canvasWidth: row.canvasWidth ?? row.pngWidth,
      canvasHeight: row.canvasHeight ?? row.pngWidth,
      variants: byRoll.get(row.id) ?? []
    }));
  }

  getArtwork(rollId: string): ArtworkDetailRow {
    const row = this.baseQuery().where(eq(rolls.id, rollId)).limit(1).all().at(0);
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    const provenance = this.db
      .select({ recipeJson: recipeRevisions.recipeJson })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .where(eq(rolls.id, rollId))
      .get();
    let recipeJson: unknown = null;
    try {
      recipeJson = provenance ? JSON.parse(provenance.recipeJson) : null;
    } catch {
      recipeJson = null;
    }
    const variants = variantRows(this.db, [rollId]);

    const collectionRows = this.db
      .select({
        id: collections.id,
        name: collections.name,
        description: collections.description,
        tags: collections.tags
      })
      .from(collections)
      .innerJoin(collectionRolls, eq(collectionRolls.collectionId, collections.id))
      .where(eq(collectionRolls.rollId, rollId))
      .orderBy(collections.name)
      .all();

    const offerRows = this.db
      .select({
        id: offers.id,
        name: offers.name,
        format: offers.format,
        license: offers.license,
        basePriceCents: offers.basePriceCents,
        currency: offers.currency
      })
      .from(offers)
      .innerJoin(offerRolls, eq(offerRolls.offerId, offers.id))
      .where(eq(offerRolls.rollId, rollId))
      .orderBy(offers.name)
      .all();

    const offerIds = offerRows.map((offer) => offer.id);
    const publicationFilters = [
      eq(publications.rollId, rollId),
      ...(offerIds.length > 0
        ? [inArray(publications.offerId, offerIds), inArray(publications.targetOfferId, offerIds)]
        : [])
    ];
    const publicationRows = this.db
      .select({
        id: publications.id,
        type: publications.type,
        channel: publications.channel,
        status: publications.status,
        url: publications.url,
        publishedAt: publications.publishedAt,
        priceCents: publications.priceCents,
        netCents: publications.netCents
      })
      .from(publications)
      .where(or(...publicationFilters))
      .orderBy(desc(publications.createdAt), desc(publications.id))
      .all();

    return {
      ...row,
      canvasWidth: row.canvasWidth ?? row.pngWidth,
      canvasHeight: row.canvasHeight ?? row.pngWidth,
      curationNotes: row.curationNotes,
      recipeJson,
      variants,
      collections: collectionRows,
      offers: offerRows,
      publications: publicationRows
    };
  }

  /** Save the hand-written curation/authorship note. The roll identity is untouched. */
  saveCurationNotes(rollId: string, notes: string): ArtworkRow {
    this.assertRoll(rollId);
    this.db.update(rolls).set({ curationNotes: notes }).where(eq(rolls.id, rollId)).run();
    return this.getRow(rollId);
  }

  addVariant(rollId: string, input: ArtworkVariantInput): ArtworkVariantRow {
    this.assertRoll(rollId);
    const timestamp = now();
    const row: ArtworkVariantRow = {
      id: randomUUID(),
      rollId,
      label: input.label?.trim() ?? '',
      pixelWidth: input.pixelWidth,
      pixelHeight: input.pixelHeight,
      aspectRatio: input.aspectRatio?.trim() ?? '',
      printSize: input.printSize?.trim() ?? '',
      dpi: input.dpi ?? null,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    this.db.insert(artworkVariants).values(row).run();
    return row;
  }

  /** Delete one variant. The roll and its PNG stay. */
  deleteVariant(rollId: string, variantId: string): void {
    const variant = this.db
      .select({ id: artworkVariants.id })
      .from(artworkVariants)
      .where(and(eq(artworkVariants.id, variantId), eq(artworkVariants.rollId, rollId)))
      .get();
    if (!variant) throw new StoreError(`roll "${rollId}" has no variant "${variantId}"`);
    this.db.delete(artworkVariants).where(eq(artworkVariants.id, variantId)).run();
  }

  private assertRoll(rollId: string): void {
    const row = this.db.select({ id: rolls.id }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
  }

  private getRow(rollId: string): ArtworkRow {
    const row = this.baseQuery().where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return {
      ...row,
      canvasWidth: row.canvasWidth ?? row.pngWidth,
      canvasHeight: row.canvasHeight ?? row.pngWidth,
      variants: variantRows(this.db, [rollId])
    };
  }

  private baseQuery() {
    return this.db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        itemCount: rolls.itemCount,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        curationNotes: rolls.curationNotes,
        createdAt: rolls.createdAt
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }
}
