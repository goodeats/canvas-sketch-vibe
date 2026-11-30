import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, inArray, ne, or } from 'drizzle-orm';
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
  keywords: string[];
}

/** A collection as the /collections index lists it. */
export interface CollectionSummaryRow {
  id: string;
  name: string;
  description: string;
  tags: string[];
  keywords: string[];
  artworkCount: number;
  createdAt: string;
  updatedAt: string;
}

/** One roll assigned to a collection, with just enough provenance to show a thumbnail. */
export interface CollectionArtworkRow {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  createdAt: string;
}

export interface CollectionDetailRow extends CollectionSummaryRow {
  artworks: CollectionArtworkRow[];
}

/** The fields a collection row owns. Tags and keywords are hand-entered lists. */
export interface CollectionInputRow {
  name: string;
  description: string;
  tags: string[];
  keywords: string[];
}

export interface ArtworkOfferRow {
  id: string;
  name: string;
  format: 'digital' | 'physical';
  license: 'personal' | 'commercial';
  basePriceCents: number | null;
  currency: string;
}

/** An offer as the /offers index lists it. */
export interface OfferSummaryRow {
  id: string;
  name: string;
  description: string;
  format: 'digital' | 'physical';
  license: 'personal' | 'commercial';
  sizeSet: string[];
  complianceStatus: string | null;
  basePriceCents: number | null;
  currency: string;
  artworkCount: number;
  createdAt: string;
  updatedAt: string;
}

/** One roll assigned to an offer, with just enough provenance to show a thumbnail. */
export interface OfferArtworkRow {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  createdAt: string;
}

export interface OfferDetailRow extends OfferSummaryRow {
  artworks: OfferArtworkRow[];
}

/** The fields an offer row owns. An offer always needs at least one roll. */
export interface OfferInputRow {
  name: string;
  description: string;
  format: 'digital' | 'physical';
  license: 'personal' | 'commercial';
  sizeSet: string[];
  complianceStatus: string | null;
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
        tags: collections.tags,
        keywords: collections.keywords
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

  /** Collections are style series. Tags and keywords are hand-entered; empty lists are valid. */
  listCollections(): CollectionSummaryRow[] {
    const rows = this.db.select().from(collections).orderBy(collections.name).all();
    const counts = new Map(
      this.db
        .select({ collectionId: collectionRolls.collectionId, n: count() })
        .from(collectionRolls)
        .groupBy(collectionRolls.collectionId)
        .all()
        .map((row) => [row.collectionId, row.n])
    );
    return rows.map((row) => ({ ...row, artworkCount: counts.get(row.id) ?? 0 }));
  }

  getCollection(collectionId: string): CollectionDetailRow {
    const row = this.db.select().from(collections).where(eq(collections.id, collectionId)).get();
    if (!row) throw new StoreError(`no collection with id "${collectionId}"`);
    const artworkCount =
      this.db
        .select({ n: count() })
        .from(collectionRolls)
        .where(eq(collectionRolls.collectionId, collectionId))
        .get()?.n ?? 0;
    const artworks = this.db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        createdAt: rolls.createdAt
      })
      .from(collectionRolls)
      .innerJoin(rolls, eq(rolls.id, collectionRolls.rollId))
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .where(eq(collectionRolls.collectionId, collectionId))
      .orderBy(desc(rolls.createdAt), desc(rolls.id))
      .all()
      .map((artwork) => ({
        ...artwork,
        canvasWidth: artwork.canvasWidth ?? artwork.pngWidth,
        canvasHeight: artwork.canvasHeight ?? artwork.pngWidth
      }));
    return { ...row, artworkCount, artworks };
  }

  createCollection(input: CollectionInputRow): CollectionDetailRow {
    this.assertNameFree(input.name);
    const id = randomUUID();
    const timestamp = now();
    this.db
      .insert(collections)
      .values({
        id,
        name: input.name,
        description: input.description,
        tags: input.tags,
        keywords: input.keywords,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    return this.getCollection(id);
  }

  /** Rename and edit tags/keywords. Rolls in the collection are untouched. */
  updateCollection(collectionId: string, input: CollectionInputRow): CollectionDetailRow {
    this.assertCollection(collectionId);
    this.assertNameFree(input.name, collectionId);
    this.db
      .update(collections)
      .set({
        name: input.name,
        description: input.description,
        tags: input.tags,
        keywords: input.keywords,
        updatedAt: now()
      })
      .where(eq(collections.id, collectionId))
      .run();
    return this.getCollection(collectionId);
  }

  /** Delete the collection and its join rows. The rolls themselves are never deleted. */
  deleteCollection(collectionId: string): void {
    this.assertCollection(collectionId);
    this.db.delete(collections).where(eq(collections.id, collectionId)).run();
  }

  addRollToCollection(collectionId: string, rollId: string): CollectionDetailRow {
    this.assertCollection(collectionId);
    this.assertRoll(rollId);
    const assigned = this.db
      .select({ collectionId: collectionRolls.collectionId })
      .from(collectionRolls)
      .where(and(eq(collectionRolls.collectionId, collectionId), eq(collectionRolls.rollId, rollId)))
      .get();
    if (!assigned) {
      this.db.insert(collectionRolls).values({ collectionId, rollId }).run();
    }
    return this.getCollection(collectionId);
  }

  removeRollFromCollection(collectionId: string, rollId: string): CollectionDetailRow {
    this.assertCollection(collectionId);
    this.assertRoll(rollId);
    this.db
      .delete(collectionRolls)
      .where(and(eq(collectionRolls.collectionId, collectionId), eq(collectionRolls.rollId, rollId)))
      .run();
    return this.getCollection(collectionId);
  }

  /** Offers are sellable packs. Price is stored in cents and never charged here. */
  listOffers(): OfferSummaryRow[] {
    const rows = this.db.select().from(offers).orderBy(offers.name).all();
    const counts = new Map(
      this.db
        .select({ offerId: offerRolls.offerId, n: count() })
        .from(offerRolls)
        .groupBy(offerRolls.offerId)
        .all()
        .map((row) => [row.offerId, row.n])
    );
    return rows.map((row) => ({ ...row, artworkCount: counts.get(row.id) ?? 0 }));
  }

  getOffer(offerId: string): OfferDetailRow {
    const row = this.db.select().from(offers).where(eq(offers.id, offerId)).get();
    if (!row) throw new StoreError(`no offer with id "${offerId}"`);
    const artworkCount =
      this.db.select({ n: count() }).from(offerRolls).where(eq(offerRolls.offerId, offerId)).get()?.n ?? 0;
    const artworks = this.db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        createdAt: rolls.createdAt
      })
      .from(offerRolls)
      .innerJoin(rolls, eq(rolls.id, offerRolls.rollId))
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .where(eq(offerRolls.offerId, offerId))
      .orderBy(desc(rolls.createdAt), desc(rolls.id))
      .all()
      .map((artwork) => ({
        ...artwork,
        canvasWidth: artwork.canvasWidth ?? artwork.pngWidth,
        canvasHeight: artwork.canvasHeight ?? artwork.pngWidth
      }));
    return { ...row, artworkCount, artworks };
  }

  /** Create an offer with at least one artwork. Extra roll ids are assigned in order. */
  createOffer(input: OfferInputRow, rollIds: string[]): OfferDetailRow {
    const uniqueRollIds = [...new Set(rollIds.map((id) => id.trim()).filter(Boolean))];
    if (uniqueRollIds.length === 0) {
      throw new StoreError('an offer needs at least one artwork');
    }
    this.assertOfferNameFree(input.name);
    for (const rollId of uniqueRollIds) this.assertRoll(rollId);
    const id = randomUUID();
    const timestamp = now();
    this.db
      .insert(offers)
      .values({
        id,
        name: input.name,
        description: input.description,
        format: input.format,
        license: input.license,
        sizeSet: input.sizeSet,
        complianceStatus: input.complianceStatus,
        basePriceCents: input.basePriceCents,
        currency: input.currency,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    for (const rollId of uniqueRollIds) {
      this.db.insert(offerRolls).values({ offerId: id, rollId }).run();
    }
    return this.getOffer(id);
  }

  /** Edit pack fields. Rolls in the offer are untouched. */
  updateOffer(offerId: string, input: OfferInputRow): OfferDetailRow {
    this.assertOffer(offerId);
    this.assertOfferNameFree(input.name, offerId);
    this.db
      .update(offers)
      .set({
        name: input.name,
        description: input.description,
        format: input.format,
        license: input.license,
        sizeSet: input.sizeSet,
        complianceStatus: input.complianceStatus,
        basePriceCents: input.basePriceCents,
        currency: input.currency,
        updatedAt: now()
      })
      .where(eq(offers.id, offerId))
      .run();
    return this.getOffer(offerId);
  }

  /** Delete the offer and its join rows. The rolls themselves are never deleted. */
  deleteOffer(offerId: string): void {
    this.assertOffer(offerId);
    this.db.delete(offers).where(eq(offers.id, offerId)).run();
  }

  addRollToOffer(offerId: string, rollId: string): OfferDetailRow {
    this.assertOffer(offerId);
    this.assertRoll(rollId);
    const assigned = this.db
      .select({ offerId: offerRolls.offerId })
      .from(offerRolls)
      .where(and(eq(offerRolls.offerId, offerId), eq(offerRolls.rollId, rollId)))
      .get();
    if (!assigned) {
      this.db.insert(offerRolls).values({ offerId, rollId }).run();
      this.db.update(offers).set({ updatedAt: now() }).where(eq(offers.id, offerId)).run();
    }
    return this.getOffer(offerId);
  }

  /** Remove a roll from an offer. The last artwork cannot be removed. */
  removeRollFromOffer(offerId: string, rollId: string): OfferDetailRow {
    this.assertOffer(offerId);
    this.assertRoll(rollId);
    const artworkCount =
      this.db.select({ n: count() }).from(offerRolls).where(eq(offerRolls.offerId, offerId)).get()?.n ?? 0;
    if (artworkCount <= 1) {
      throw new StoreError('an offer needs at least one artwork');
    }
    this.db
      .delete(offerRolls)
      .where(and(eq(offerRolls.offerId, offerId), eq(offerRolls.rollId, rollId)))
      .run();
    this.db.update(offers).set({ updatedAt: now() }).where(eq(offers.id, offerId)).run();
    return this.getOffer(offerId);
  }

  private assertCollection(collectionId: string): void {
    const row = this.db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.id, collectionId))
      .get();
    if (!row) throw new StoreError(`no collection with id "${collectionId}"`);
  }

  private assertNameFree(name: string, exceptId?: string): void {
    const conflict = this.db
      .select({ id: collections.id })
      .from(collections)
      .where(
        exceptId ? and(eq(collections.name, name), ne(collections.id, exceptId)) : eq(collections.name, name)
      )
      .get();
    if (conflict) throw new StoreError(`a collection named "${name}" already exists`);
  }

  private assertOffer(offerId: string): void {
    const row = this.db.select({ id: offers.id }).from(offers).where(eq(offers.id, offerId)).get();
    if (!row) throw new StoreError(`no offer with id "${offerId}"`);
  }

  private assertOfferNameFree(name: string, exceptId?: string): void {
    const conflict = this.db
      .select({ id: offers.id })
      .from(offers)
      .where(exceptId ? and(eq(offers.name, name), ne(offers.id, exceptId)) : eq(offers.name, name))
      .get();
    if (conflict) throw new StoreError(`an offer named "${name}" already exists`);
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
