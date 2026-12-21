import { randomUUID } from 'node:crypto';
import { recipeRevisions, recipes, rolls, StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { and, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import {
  artworkVariants,
  campaigns,
  campaignVariantPublications,
  campaignVariants,
  collectionRolls,
  collections,
  offerRolls,
  offers,
  publications
} from './schema.js';
import type { StoreDb } from './store-db.js';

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
  /** Publications that list this offer or promote it (offer_id or target_offer_id). */
  publications: PublicationSummaryRow[];
  /** Campaigns that test this offer (PAT-228). */
  campaigns: CampaignSummaryRow[];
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

/** Full publication row for /publications CRUD (PAT-185). */
export interface PublicationSummaryRow {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  url: string | null;
  status: 'draft' | 'live' | 'paused' | 'removed';
  publishedAt: string | null;
  priceCents: number | null;
  feesCents: number | null;
  netCents: number | null;
  visits: number;
  favorites: number;
  orders: number;
  clicks: number;
  referralTag: string | null;
  renewsAt: string | null;
  notes: string | null;
  rollId: string | null;
  offerId: string | null;
  targetOfferId: string | null;
  subjectLabel: string;
  targetOfferLabel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicationDetailRow extends PublicationSummaryRow {
  /** Creative variants that link this publication (PAT-228). */
  campaigns: CampaignIncomingLinkRow[];
}

/** Raw rows the Studio dashboard rollup needs (assembled in the publications service). */
export interface DashboardMetricsSource {
  publications: PublicationSummaryRow[];
  offerNames: Record<string, string>;
  offerRolls: Record<string, string[]>;
  collections: Array<{ id: string; name: string; rollIds: string[] }>;
}

export type CampaignStatus = 'draft' | 'active' | 'completed';
export type CampaignVariantResult = 'pending' | 'pass' | 'fail';

/** A campaign as the /campaigns index lists it. */
export interface CampaignSummaryRow {
  id: string;
  name: string;
  hypothesis: string;
  offerId: string;
  offerName: string;
  metricLabel: string;
  startDate: string | null;
  endDate: string | null;
  status: CampaignStatus;
  winnerVariantId: string | null;
  notes: string | null;
  variantCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Linked publication shown on a variant for reference numbers only. */
export interface CampaignVariantPublicationRow {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  status: 'draft' | 'live' | 'paused' | 'removed';
  visits: number;
  orders: number;
  clicks: number;
}

export interface CampaignVariantRow {
  id: string;
  campaignId: string;
  angleName: string;
  channel: string | null;
  positioning: string | null;
  headline: string | null;
  body: string | null;
  ctaLabel: string | null;
  cropMockupNotes: string | null;
  featuredRollId: string | null;
  featuredRollLabel: string | null;
  artworkVariantId: string | null;
  startDate: string | null;
  endDate: string | null;
  metricValue: number | null;
  result: CampaignVariantResult;
  landingSlug: string | null;
  landingPublished: boolean;
  storefrontUrl: string | null;
  publications: CampaignVariantPublicationRow[];
  createdAt: string;
  updatedAt: string;
}

export interface CampaignDetailRow extends CampaignSummaryRow {
  variants: CampaignVariantRow[];
  /** Rolls on the campaign's offer — used to pick a featured artwork. */
  offerArtworks: OfferArtworkRow[];
}

export interface CampaignInputRow {
  name: string;
  hypothesis: string;
  offerId: string;
  metricLabel: string;
  startDate: string | null;
  endDate: string | null;
  status: CampaignStatus;
  notes: string | null;
}

export interface CampaignVariantInputRow {
  angleName: string;
  channel: string | null;
  positioning: string | null;
  headline: string | null;
  body: string | null;
  ctaLabel: string | null;
  cropMockupNotes: string | null;
  featuredRollId: string | null;
  artworkVariantId: string | null;
  startDate: string | null;
  endDate: string | null;
  metricValue: number | null;
  result: CampaignVariantResult;
  landingSlug: string | null;
  landingPublished: boolean;
  storefrontUrl: string | null;
}

/** Incoming campaign/variant link shown on offer, artwork, and publication detail. */
export interface CampaignIncomingLinkRow {
  campaignId: string;
  campaignName: string;
  campaignStatus: CampaignStatus;
  variantId: string;
  angleName: string;
  channel: string | null;
  result: CampaignVariantResult;
  metricLabel: string;
  metricValue: number | null;
}

/** Public landing lookup by human-readable slug (PAT-231). */
export interface LandingBySlugRow {
  variantId: string;
  campaignId: string;
  campaignName: string;
  campaignStatus: CampaignStatus;
  angleName: string;
  headline: string | null;
  body: string | null;
  ctaLabel: string | null;
  landingSlug: string;
  landingPublished: boolean;
  storefrontUrl: string | null;
  featuredRollId: string | null;
  pngWidth: number | null;
  canvasWidth: number | null;
  canvasHeight: number | null;
  offerId: string;
  offerName: string;
  offerDescription: string;
  offerLicense: 'personal' | 'commercial';
  offerSizeSet: string[];
  offerBasePriceCents: number | null;
  offerCurrency: string;
  /** Linked publications (any status); the landing service picks a live hop target. */
  publications: Array<{
    id: string;
    status: 'draft' | 'live' | 'paused' | 'removed';
    url: string | null;
    referralTag: string | null;
    channel: string;
  }>;
}

export interface PublicationInputRow {
  type: 'sale' | 'promo';
  channel: string;
  url: string | null;
  status: 'draft' | 'live' | 'paused' | 'removed';
  publishedAt: string | null;
  priceCents: number | null;
  feesCents: number | null;
  netCents: number | null;
  visits: number;
  favorites: number;
  orders: number;
  clicks: number;
  referralTag: string | null;
  renewsAt: string | null;
  notes: string | null;
  rollId: string | null;
  offerId: string | null;
  targetOfferId: string | null;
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
  /** Campaign variants that feature this roll (PAT-228). */
  campaigns: CampaignIncomingLinkRow[];
}

interface PublicationLabelLookups {
  offerNames: Map<string, string>;
  rollLabels: Map<string, string>;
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
      publications: publicationRows,
      campaigns: this.incomingCampaignsForRoll(rollId)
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
    const artworks = this.listOfferArtworks(offerId);
    const publicationRows = this.db
      .select()
      .from(publications)
      .where(or(eq(publications.offerId, offerId), eq(publications.targetOfferId, offerId)))
      .orderBy(desc(publications.createdAt), desc(publications.id))
      .all();
    const publicationLookups = this.publicationLookups(publicationRows);
    return {
      ...row,
      artworkCount,
      artworks,
      publications: publicationRows.map((publication) =>
        this.toPublicationSummary(publication, publicationLookups)
      ),
      campaigns: this.listCampaignSummariesForOffer(offerId)
    };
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
    this.db.transaction((tx) => {
      tx.insert(offers)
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
        tx.insert(offerRolls).values({ offerId: id, rollId }).run();
      }
    });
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

  /** Publications are channel listings and promos. All metrics are stored as typed numbers. */
  listPublications(): PublicationSummaryRow[] {
    const rows = this.db
      .select()
      .from(publications)
      .orderBy(desc(publications.createdAt), desc(publications.id))
      .all();
    const lookups = this.publicationLookups(rows);
    return rows.map((row) => this.toPublicationSummary(row, lookups));
  }

  getPublication(publicationId: string): PublicationDetailRow {
    const row = this.db.select().from(publications).where(eq(publications.id, publicationId)).get();
    if (!row) throw new StoreError(`no publication with id "${publicationId}"`);
    return {
      ...this.toPublicationSummary(row, this.publicationLookups([row])),
      campaigns: this.incomingCampaignsForPublication(publicationId)
    };
  }

  /**
   * Create a publication. Exactly one of rollId/offerId must be set. A promo also needs
   * targetOfferId. Deleting the publication later never deletes the offer or roll.
   */
  createPublication(input: PublicationInputRow): PublicationDetailRow {
    this.assertPublicationLinks(input);
    const id = randomUUID();
    const timestamp = now();
    this.db
      .insert(publications)
      .values({
        id,
        type: input.type,
        channel: input.channel,
        url: input.url,
        status: input.status,
        publishedAt: input.publishedAt,
        priceCents: input.priceCents,
        feesCents: input.feesCents,
        netCents: input.netCents,
        visits: input.visits,
        favorites: input.favorites,
        orders: input.orders,
        clicks: input.clicks,
        referralTag: input.referralTag,
        renewsAt: input.renewsAt,
        notes: input.notes,
        rollId: input.rollId,
        offerId: input.offerId,
        targetOfferId: input.targetOfferId,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    return this.getPublication(id);
  }

  updatePublication(
    publicationId: string,
    input: Omit<PublicationInputRow, 'clicks'>,
    clickCorrection?: { expected: number; value: number }
  ): PublicationDetailRow {
    this.assertPublication(publicationId);
    this.assertPublicationLinks(input);
    const result = this.db
      .update(publications)
      .set({
        type: input.type,
        channel: input.channel,
        url: input.url,
        status: input.status,
        publishedAt: input.publishedAt,
        priceCents: input.priceCents,
        feesCents: input.feesCents,
        netCents: input.netCents,
        visits: input.visits,
        favorites: input.favorites,
        orders: input.orders,
        clicks: clickCorrection?.value,
        referralTag: input.referralTag,
        renewsAt: input.renewsAt,
        notes: input.notes,
        rollId: input.rollId,
        offerId: input.offerId,
        targetOfferId: input.targetOfferId,
        updatedAt: now()
      })
      .where(
        and(
          eq(publications.id, publicationId),
          clickCorrection && eq(publications.clicks, clickCorrection.expected)
        )
      )
      .run();
    if (result.changes === 0) {
      this.assertPublication(publicationId);
      throw new StoreError(
        'The click count changed while you were editing. Review the current count and try again.'
      );
    }
    return this.getPublication(publicationId);
  }

  /** Delete the publication only. The linked offer and roll stay. */
  deletePublication(publicationId: string): void {
    this.assertPublication(publicationId);
    this.db.delete(publications).where(eq(publications.id, publicationId)).run();
  }

  /** Campaigns are offer-angle tests. Metric values and winners stay hand-entered. */
  listCampaigns(): CampaignSummaryRow[] {
    const rows = this.db.select().from(campaigns).orderBy(campaigns.name).all();
    const counts = new Map(
      this.db
        .select({ campaignId: campaignVariants.campaignId, n: count() })
        .from(campaignVariants)
        .groupBy(campaignVariants.campaignId)
        .all()
        .map((row) => [row.campaignId, row.n])
    );
    return rows.map((row) => this.toCampaignSummary(row, counts.get(row.id) ?? 0));
  }

  getCampaign(campaignId: string): CampaignDetailRow {
    const row = this.db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get();
    if (!row) throw new StoreError(`no campaign with id "${campaignId}"`);
    const variantCount =
      this.db
        .select({ n: count() })
        .from(campaignVariants)
        .where(eq(campaignVariants.campaignId, campaignId))
        .get()?.n ?? 0;
    const variants = this.listVariantsForCampaign(campaignId);
    const offerArtworks = this.listOfferArtworks(row.offerId);
    return {
      ...this.toCampaignSummary(row, variantCount),
      variants,
      offerArtworks
    };
  }

  createCampaign(input: CampaignInputRow): CampaignDetailRow {
    this.assertOffer(input.offerId);
    this.assertCampaignNameFree(input.name);
    const id = randomUUID();
    const timestamp = now();
    this.db
      .insert(campaigns)
      .values({
        id,
        name: input.name,
        hypothesis: input.hypothesis,
        offerId: input.offerId,
        metricLabel: input.metricLabel,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status,
        winnerVariantId: null,
        notes: input.notes,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    return this.getCampaign(id);
  }

  updateCampaign(campaignId: string, input: CampaignInputRow): CampaignDetailRow {
    const existing = this.db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get();
    if (!existing) throw new StoreError(`no campaign with id "${campaignId}"`);
    this.assertOffer(input.offerId);
    this.assertCampaignNameFree(input.name, campaignId);
    if (input.offerId !== existing.offerId) {
      this.assertVariantsStillValidForOffer(campaignId, input.offerId);
    }
    this.db
      .update(campaigns)
      .set({
        name: input.name,
        hypothesis: input.hypothesis,
        offerId: input.offerId,
        metricLabel: input.metricLabel,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status,
        notes: input.notes,
        updatedAt: now()
      })
      .where(eq(campaigns.id, campaignId))
      .run();
    return this.getCampaign(campaignId);
  }

  /**
   * Delete the campaign and its variants / join rows. Offers, rolls, and publications stay.
   */
  deleteCampaign(campaignId: string): void {
    this.assertCampaign(campaignId);
    this.db.delete(campaigns).where(eq(campaigns.id, campaignId)).run();
  }

  /**
   * Resolve a public landing by human-readable slug. Visibility (published vs preview) is
   * decided in the landings service — this returns the row whenever the slug exists.
   */
  getLandingBySlug(slug: string): LandingBySlugRow | null {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) return null;
    const row = this.db
      .select({
        variantId: campaignVariants.id,
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        campaignStatus: campaigns.status,
        angleName: campaignVariants.angleName,
        headline: campaignVariants.headline,
        body: campaignVariants.body,
        ctaLabel: campaignVariants.ctaLabel,
        landingSlug: campaignVariants.landingSlug,
        landingPublished: campaignVariants.landingPublished,
        storefrontUrl: campaignVariants.storefrontUrl,
        featuredRollId: campaignVariants.featuredRollId,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        offerId: offers.id,
        offerName: offers.name,
        offerDescription: offers.description,
        offerLicense: offers.license,
        offerSizeSet: offers.sizeSet,
        offerBasePriceCents: offers.basePriceCents,
        offerCurrency: offers.currency
      })
      .from(campaignVariants)
      .innerJoin(campaigns, eq(campaigns.id, campaignVariants.campaignId))
      .innerJoin(offers, eq(offers.id, campaigns.offerId))
      .leftJoin(rolls, eq(rolls.id, campaignVariants.featuredRollId))
      .leftJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .where(eq(campaignVariants.landingSlug, normalized))
      .get();
    if (!row || !row.landingSlug) return null;

    const publicationRows = this.db
      .select({
        id: publications.id,
        status: publications.status,
        url: publications.url,
        referralTag: publications.referralTag,
        channel: publications.channel
      })
      .from(campaignVariantPublications)
      .innerJoin(publications, eq(publications.id, campaignVariantPublications.publicationId))
      .where(eq(campaignVariantPublications.variantId, row.variantId))
      .all();

    return {
      variantId: row.variantId,
      campaignId: row.campaignId,
      campaignName: row.campaignName,
      campaignStatus: row.campaignStatus,
      angleName: row.angleName,
      headline: row.headline,
      body: row.body,
      ctaLabel: row.ctaLabel,
      landingSlug: row.landingSlug,
      landingPublished: row.landingPublished,
      storefrontUrl: row.storefrontUrl,
      featuredRollId: row.featuredRollId,
      pngWidth: row.pngWidth,
      canvasWidth: row.canvasWidth,
      canvasHeight: row.canvasHeight,
      offerId: row.offerId,
      offerName: row.offerName,
      offerDescription: row.offerDescription,
      offerLicense: row.offerLicense,
      offerSizeSet: Array.isArray(row.offerSizeSet) ? row.offerSizeSet : [],
      offerBasePriceCents: row.offerBasePriceCents,
      offerCurrency: row.offerCurrency,
      publications: publicationRows
    };
  }

  /** First-party click count for `/go/:publicationId` (PAT-231). */
  incrementPublicationClicks(publicationId: string): number {
    const row = this.db
      .update(publications)
      .set({ clicks: sql`${publications.clicks} + 1`, updatedAt: now() })
      .where(eq(publications.id, publicationId))
      .returning({ clicks: publications.clicks })
      .get();
    if (!row) throw new StoreError(`no publication with id "${publicationId}"`);
    return row.clicks;
  }

  createCampaignVariant(campaignId: string, input: CampaignVariantInputRow): CampaignDetailRow {
    const campaign = this.assertCampaign(campaignId);
    this.assertVariantLinks(campaign.offerId, input);
    this.assertLandingSlugFree(input.landingSlug);
    const id = randomUUID();
    const timestamp = now();
    this.db
      .insert(campaignVariants)
      .values({
        id,
        campaignId,
        angleName: input.angleName,
        channel: input.channel,
        positioning: input.positioning,
        headline: input.headline,
        body: input.body,
        ctaLabel: input.ctaLabel,
        cropMockupNotes: input.cropMockupNotes,
        featuredRollId: input.featuredRollId,
        artworkVariantId: input.artworkVariantId,
        startDate: input.startDate,
        endDate: input.endDate,
        metricValue: input.metricValue,
        result: input.result,
        landingSlug: input.landingSlug,
        landingPublished: input.landingPublished,
        storefrontUrl: input.storefrontUrl,
        createdAt: timestamp,
        updatedAt: timestamp
      })
      .run();
    this.db.update(campaigns).set({ updatedAt: timestamp }).where(eq(campaigns.id, campaignId)).run();
    return this.getCampaign(campaignId);
  }

  updateCampaignVariant(
    campaignId: string,
    variantId: string,
    input: CampaignVariantInputRow
  ): CampaignDetailRow {
    const campaign = this.assertCampaign(campaignId);
    this.assertVariantInCampaign(campaignId, variantId);
    this.assertVariantLinks(campaign.offerId, input);
    this.assertLandingSlugFree(input.landingSlug, variantId);
    const timestamp = now();
    this.db
      .update(campaignVariants)
      .set({
        angleName: input.angleName,
        channel: input.channel,
        positioning: input.positioning,
        headline: input.headline,
        body: input.body,
        ctaLabel: input.ctaLabel,
        cropMockupNotes: input.cropMockupNotes,
        featuredRollId: input.featuredRollId,
        artworkVariantId: input.artworkVariantId,
        startDate: input.startDate,
        endDate: input.endDate,
        metricValue: input.metricValue,
        result: input.result,
        landingSlug: input.landingSlug,
        landingPublished: input.landingPublished,
        storefrontUrl: input.storefrontUrl,
        updatedAt: timestamp
      })
      .where(eq(campaignVariants.id, variantId))
      .run();
    this.db.update(campaigns).set({ updatedAt: timestamp }).where(eq(campaigns.id, campaignId)).run();
    return this.getCampaign(campaignId);
  }

  /** Delete one campaign variant. Clears winner if it pointed here. Publications stay. */
  deleteCampaignVariant(campaignId: string, variantId: string): CampaignDetailRow {
    const campaign = this.assertCampaign(campaignId);
    this.assertVariantInCampaign(campaignId, variantId);
    this.db.delete(campaignVariants).where(eq(campaignVariants.id, variantId)).run();
    const timestamp = now();
    if (campaign.winnerVariantId === variantId) {
      this.db
        .update(campaigns)
        .set({ winnerVariantId: null, updatedAt: timestamp })
        .where(eq(campaigns.id, campaignId))
        .run();
    } else {
      this.db.update(campaigns).set({ updatedAt: timestamp }).where(eq(campaigns.id, campaignId)).run();
    }
    return this.getCampaign(campaignId);
  }

  linkCampaignPublication(campaignId: string, variantId: string, publicationId: string): CampaignDetailRow {
    this.assertCampaign(campaignId);
    this.assertVariantInCampaign(campaignId, variantId);
    this.assertPublication(publicationId);
    const linked = this.db
      .select({ variantId: campaignVariantPublications.variantId })
      .from(campaignVariantPublications)
      .where(
        and(
          eq(campaignVariantPublications.variantId, variantId),
          eq(campaignVariantPublications.publicationId, publicationId)
        )
      )
      .get();
    if (!linked) {
      this.db.insert(campaignVariantPublications).values({ variantId, publicationId }).run();
      this.db.update(campaigns).set({ updatedAt: now() }).where(eq(campaigns.id, campaignId)).run();
    }
    return this.getCampaign(campaignId);
  }

  unlinkCampaignPublication(campaignId: string, variantId: string, publicationId: string): CampaignDetailRow {
    this.assertCampaign(campaignId);
    this.assertVariantInCampaign(campaignId, variantId);
    this.assertPublication(publicationId);
    this.db
      .delete(campaignVariantPublications)
      .where(
        and(
          eq(campaignVariantPublications.variantId, variantId),
          eq(campaignVariantPublications.publicationId, publicationId)
        )
      )
      .run();
    this.db.update(campaigns).set({ updatedAt: now() }).where(eq(campaigns.id, campaignId)).run();
    return this.getCampaign(campaignId);
  }

  /** Manual declared winner only — never auto-picked from metrics. */
  setCampaignWinner(campaignId: string, variantId: string | null): CampaignDetailRow {
    this.assertCampaign(campaignId);
    if (variantId) this.assertVariantInCampaign(campaignId, variantId);
    this.db
      .update(campaigns)
      .set({ winnerVariantId: variantId, updatedAt: now() })
      .where(eq(campaigns.id, campaignId))
      .run();
    return this.getCampaign(campaignId);
  }

  /**
   * Source rows for Studio dashboard rollups (PAT-186). The publications service
   * runs the pure aggregator; the store only reads hand-entered publication fields
   * plus offer/collection membership for breakdowns.
   */
  getDashboardMetricsSource(): DashboardMetricsSource {
    const publicationRows = this.listPublications();
    const offerRows = this.db.select({ id: offers.id, name: offers.name }).from(offers).all();
    const offerNames = Object.fromEntries(offerRows.map((row) => [row.id, row.name]));
    const offerRollRows = this.db
      .select({ offerId: offerRolls.offerId, rollId: offerRolls.rollId })
      .from(offerRolls)
      .all();
    const offerRollMap: Record<string, string[]> = {};
    for (const row of offerRollRows) {
      const list = offerRollMap[row.offerId] ?? [];
      list.push(row.rollId);
      offerRollMap[row.offerId] = list;
    }
    const collectionRows = this.listCollections();
    const membership = this.db
      .select({ collectionId: collectionRolls.collectionId, rollId: collectionRolls.rollId })
      .from(collectionRolls)
      .all();
    const rollsByCollection = new Map<string, string[]>();
    for (const row of membership) {
      const list = rollsByCollection.get(row.collectionId) ?? [];
      list.push(row.rollId);
      rollsByCollection.set(row.collectionId, list);
    }

    return {
      publications: publicationRows,
      offerNames,
      offerRolls: offerRollMap,
      collections: collectionRows.map((row) => ({
        id: row.id,
        name: row.name,
        rollIds: rollsByCollection.get(row.id) ?? []
      }))
    };
  }

  private listOfferArtworks(offerId: string): OfferArtworkRow[] {
    return this.db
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
  }

  private listCampaignSummariesForOffer(offerId: string): CampaignSummaryRow[] {
    const rows = this.db
      .select()
      .from(campaigns)
      .where(eq(campaigns.offerId, offerId))
      .orderBy(campaigns.name)
      .all();
    const counts = new Map(
      this.db
        .select({ campaignId: campaignVariants.campaignId, n: count() })
        .from(campaignVariants)
        .groupBy(campaignVariants.campaignId)
        .all()
        .map((row) => [row.campaignId, row.n])
    );
    return rows.map((row) => this.toCampaignSummary(row, counts.get(row.id) ?? 0));
  }

  private listVariantsForCampaign(campaignId: string): CampaignVariantRow[] {
    const rows = this.db
      .select()
      .from(campaignVariants)
      .where(eq(campaignVariants.campaignId, campaignId))
      .all();
    const variantIds = rows.map((row) => row.id);
    const publicationLinks =
      variantIds.length === 0
        ? []
        : this.db
            .select({
              variantId: campaignVariantPublications.variantId,
              id: publications.id,
              type: publications.type,
              channel: publications.channel,
              status: publications.status,
              visits: publications.visits,
              orders: publications.orders,
              clicks: publications.clicks
            })
            .from(campaignVariantPublications)
            .innerJoin(publications, eq(publications.id, campaignVariantPublications.publicationId))
            .where(inArray(campaignVariantPublications.variantId, variantIds))
            .all();
    const pubsByVariant = new Map<string, CampaignVariantPublicationRow[]>();
    for (const link of publicationLinks) {
      const list = pubsByVariant.get(link.variantId) ?? [];
      list.push({
        id: link.id,
        type: link.type,
        channel: link.channel,
        status: link.status,
        visits: link.visits,
        orders: link.orders,
        clicks: link.clicks
      });
      pubsByVariant.set(link.variantId, list);
    }
    const featuredIds = [...new Set(rows.map((row) => row.featuredRollId).filter(Boolean))] as string[];
    const featuredLabels = new Map<string, string>();
    if (featuredIds.length > 0) {
      for (const artwork of this.db
        .select({
          id: rolls.id,
          recipe: recipes.name,
          seed: rolls.seed
        })
        .from(rolls)
        .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
        .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
        .where(inArray(rolls.id, featuredIds))
        .all()) {
        featuredLabels.set(artwork.id, `${artwork.recipe} · ${artwork.seed}`);
      }
    }
    const mapped = rows.map((row) => ({
      id: row.id,
      campaignId: row.campaignId,
      angleName: row.angleName,
      channel: row.channel,
      positioning: row.positioning,
      headline: row.headline,
      body: row.body,
      ctaLabel: row.ctaLabel,
      cropMockupNotes: row.cropMockupNotes,
      featuredRollId: row.featuredRollId,
      featuredRollLabel: row.featuredRollId ? (featuredLabels.get(row.featuredRollId) ?? null) : null,
      artworkVariantId: row.artworkVariantId,
      startDate: row.startDate,
      endDate: row.endDate,
      metricValue: row.metricValue,
      result: row.result,
      landingSlug: row.landingSlug,
      landingPublished: row.landingPublished,
      storefrontUrl: row.storefrontUrl,
      publications: pubsByVariant.get(row.id) ?? [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    }));
    // Same featured artwork together, then angle name for a stable scan order.
    return mapped.sort((a, b) => {
      const aKey = a.featuredRollId ?? '';
      const bKey = b.featuredRollId ?? '';
      if (aKey !== bKey) {
        if (aKey === '') return 1;
        if (bKey === '') return -1;
        return aKey.localeCompare(bKey);
      }
      return a.angleName.localeCompare(b.angleName) || a.id.localeCompare(b.id);
    });
  }

  private incomingCampaignsForRoll(rollId: string): CampaignIncomingLinkRow[] {
    return this.db
      .select({
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        campaignStatus: campaigns.status,
        variantId: campaignVariants.id,
        angleName: campaignVariants.angleName,
        channel: campaignVariants.channel,
        result: campaignVariants.result,
        metricLabel: campaigns.metricLabel,
        metricValue: campaignVariants.metricValue
      })
      .from(campaignVariants)
      .innerJoin(campaigns, eq(campaigns.id, campaignVariants.campaignId))
      .where(eq(campaignVariants.featuredRollId, rollId))
      .orderBy(campaigns.name, campaignVariants.angleName)
      .all();
  }

  private incomingCampaignsForPublication(publicationId: string): CampaignIncomingLinkRow[] {
    return this.db
      .select({
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        campaignStatus: campaigns.status,
        variantId: campaignVariants.id,
        angleName: campaignVariants.angleName,
        channel: campaignVariants.channel,
        result: campaignVariants.result,
        metricLabel: campaigns.metricLabel,
        metricValue: campaignVariants.metricValue
      })
      .from(campaignVariantPublications)
      .innerJoin(campaignVariants, eq(campaignVariants.id, campaignVariantPublications.variantId))
      .innerJoin(campaigns, eq(campaigns.id, campaignVariants.campaignId))
      .where(eq(campaignVariantPublications.publicationId, publicationId))
      .orderBy(campaigns.name, campaignVariants.angleName)
      .all();
  }

  private toCampaignSummary(row: typeof campaigns.$inferSelect, variantCount: number): CampaignSummaryRow {
    return {
      id: row.id,
      name: row.name,
      hypothesis: row.hypothesis,
      offerId: row.offerId,
      offerName: this.offerName(row.offerId),
      metricLabel: row.metricLabel,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status,
      winnerVariantId: row.winnerVariantId,
      notes: row.notes,
      variantCount,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private assertCampaign(campaignId: string): typeof campaigns.$inferSelect {
    const row = this.db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get();
    if (!row) throw new StoreError(`no campaign with id "${campaignId}"`);
    return row;
  }

  private assertCampaignNameFree(name: string, exceptId?: string): void {
    const conflict = this.db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(exceptId ? and(eq(campaigns.name, name), ne(campaigns.id, exceptId)) : eq(campaigns.name, name))
      .get();
    if (conflict) throw new StoreError(`a campaign named "${name}" already exists`);
  }

  private assertVariantInCampaign(campaignId: string, variantId: string): void {
    const row = this.db
      .select({ id: campaignVariants.id })
      .from(campaignVariants)
      .where(and(eq(campaignVariants.id, variantId), eq(campaignVariants.campaignId, campaignId)))
      .get();
    if (!row) throw new StoreError(`campaign "${campaignId}" has no variant "${variantId}"`);
  }

  private assertVariantLinks(offerId: string, input: CampaignVariantInputRow): void {
    if (input.featuredRollId) {
      this.assertRoll(input.featuredRollId);
      const onOffer = this.db
        .select({ rollId: offerRolls.rollId })
        .from(offerRolls)
        .where(and(eq(offerRolls.offerId, offerId), eq(offerRolls.rollId, input.featuredRollId)))
        .get();
      if (!onOffer) {
        throw new StoreError('featured artwork must belong to the campaign offer');
      }
    }
    if (input.artworkVariantId) {
      const variant = this.db
        .select({ id: artworkVariants.id, rollId: artworkVariants.rollId })
        .from(artworkVariants)
        .where(eq(artworkVariants.id, input.artworkVariantId))
        .get();
      if (!variant) throw new StoreError(`no artwork variant with id "${input.artworkVariantId}"`);
      if (input.featuredRollId && variant.rollId !== input.featuredRollId) {
        throw new StoreError('artwork variant must belong to the featured artwork');
      }
      if (!input.featuredRollId) {
        const onOffer = this.db
          .select({ rollId: offerRolls.rollId })
          .from(offerRolls)
          .where(and(eq(offerRolls.offerId, offerId), eq(offerRolls.rollId, variant.rollId)))
          .get();
        if (!onOffer) {
          throw new StoreError('artwork variant must belong to an artwork on the campaign offer');
        }
      }
    }
  }

  private assertLandingSlugFree(landingSlug: string | null, exceptVariantId?: string): void {
    if (!landingSlug) return;
    const conflict = this.db
      .select({ id: campaignVariants.id })
      .from(campaignVariants)
      .where(
        exceptVariantId
          ? and(eq(campaignVariants.landingSlug, landingSlug), ne(campaignVariants.id, exceptVariantId))
          : eq(campaignVariants.landingSlug, landingSlug)
      )
      .get();
    if (conflict) throw new StoreError(`a landing slug "${landingSlug}" already exists`);
  }

  private assertVariantsStillValidForOffer(campaignId: string, offerId: string): void {
    const featured = this.db
      .select({ featuredRollId: campaignVariants.featuredRollId })
      .from(campaignVariants)
      .where(eq(campaignVariants.campaignId, campaignId))
      .all()
      .map((row) => row.featuredRollId)
      .filter((id): id is string => Boolean(id));
    for (const rollId of featured) {
      const onOffer = this.db
        .select({ rollId: offerRolls.rollId })
        .from(offerRolls)
        .where(and(eq(offerRolls.offerId, offerId), eq(offerRolls.rollId, rollId)))
        .get();
      if (!onOffer) {
        throw new StoreError('cannot change offer while a variant features artwork outside that offer');
      }
    }
  }

  /** Batch label lookups so publication lists cost a fixed number of queries regardless of length. */
  private publicationLookups(rows: Array<typeof publications.$inferSelect>): PublicationLabelLookups {
    const offerIds = new Set<string>();
    const rollIds = new Set<string>();
    for (const row of rows) {
      if (row.offerId) offerIds.add(row.offerId);
      if (row.targetOfferId) offerIds.add(row.targetOfferId);
      if (!row.offerId && row.rollId) rollIds.add(row.rollId);
    }
    const offerNames = new Map<string, string>();
    if (offerIds.size > 0) {
      for (const offer of this.db
        .select({ id: offers.id, name: offers.name })
        .from(offers)
        .where(inArray(offers.id, [...offerIds]))
        .all()) {
        offerNames.set(offer.id, offer.name);
      }
    }
    const rollLabels = new Map<string, string>();
    if (rollIds.size > 0) {
      for (const roll of this.db
        .select({ id: rolls.id, recipe: recipes.name, seed: rolls.seed })
        .from(rolls)
        .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
        .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
        .where(inArray(rolls.id, [...rollIds]))
        .all()) {
        rollLabels.set(roll.id, `${roll.recipe} · ${roll.seed}`);
      }
    }
    return { offerNames, rollLabels };
  }

  private toPublicationSummary(
    row: typeof publications.$inferSelect,
    lookups: PublicationLabelLookups
  ): PublicationSummaryRow {
    return {
      id: row.id,
      type: row.type,
      channel: row.channel,
      url: row.url,
      status: row.status,
      publishedAt: row.publishedAt,
      priceCents: row.priceCents,
      feesCents: row.feesCents,
      netCents: row.netCents,
      visits: row.visits,
      favorites: row.favorites,
      orders: row.orders,
      clicks: row.clicks,
      referralTag: row.referralTag,
      renewsAt: row.renewsAt,
      notes: row.notes,
      rollId: row.rollId,
      offerId: row.offerId,
      targetOfferId: row.targetOfferId,
      subjectLabel: this.publicationSubjectLabel(row.rollId, row.offerId, lookups),
      targetOfferLabel: row.targetOfferId
        ? (lookups.offerNames.get(row.targetOfferId) ?? 'Unknown offer')
        : null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private publicationSubjectLabel(
    rollId: string | null,
    offerId: string | null,
    lookups: PublicationLabelLookups
  ): string {
    if (offerId) return lookups.offerNames.get(offerId) ?? 'Unknown offer';
    if (rollId) return lookups.rollLabels.get(rollId) ?? 'Unknown artwork';
    return 'Unknown item';
  }

  private offerName(offerId: string): string {
    return (
      this.db.select({ name: offers.name }).from(offers).where(eq(offers.id, offerId)).get()?.name ??
      'Unknown offer'
    );
  }

  private assertPublication(publicationId: string): void {
    const row = this.db
      .select({ id: publications.id })
      .from(publications)
      .where(eq(publications.id, publicationId))
      .get();
    if (!row) throw new StoreError(`no publication with id "${publicationId}"`);
  }

  private assertPublicationLinks(
    input: Pick<PublicationInputRow, 'rollId' | 'offerId' | 'type' | 'targetOfferId'>
  ): void {
    const hasRoll = Boolean(input.rollId);
    const hasOffer = Boolean(input.offerId);
    if (hasRoll === hasOffer) {
      throw new StoreError('a publication needs exactly one of an artwork or an offer');
    }
    if (input.rollId) this.assertRoll(input.rollId);
    if (input.offerId) this.assertOffer(input.offerId);
    if (input.type === 'promo') {
      if (!input.targetOfferId) {
        throw new StoreError('a promo publication needs a target offer');
      }
      this.assertOffer(input.targetOfferId);
    } else if (input.targetOfferId) {
      throw new StoreError('only a promo publication can have a target offer');
    }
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
