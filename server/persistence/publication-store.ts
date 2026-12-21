import { randomUUID } from 'node:crypto';
import { recipeRevisions, recipes, rolls, StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { CampaignIncomingLinkRow, CampaignVariantPublicationRow } from './artwork-store.js';
import { campaigns, campaignVariantPublications, campaignVariants, offers, publications } from './schema.js';
import type { StoreDb } from './store-db.js';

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

/** Linked publication as a campaign variant lists it. */
export interface VariantPublicationLinkRow extends CampaignVariantPublicationRow {
  variantId: string;
}

/** Linked publication used by a public landing page. */
export interface LandingPublicationRow {
  id: string;
  status: 'draft' | 'live' | 'paused' | 'removed';
  url: string | null;
  referralTag: string | null;
  channel: string;
}

const now = () => new Date().toISOString();

interface PublicationLabelLookups {
  offerNames: Map<string, string>;
  rollLabels: Map<string, string>;
}

/** Publication persistence. Other stores read publication rows through this module. */
export class PublicationStore {
  constructor(private readonly db: StoreDb) {}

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

  /** Publications linked to a roll or its offers, for artwork detail. */
  listForRoll(rollId: string, offerIds: string[]): ArtworkPublicationRow[] {
    const publicationFilters = [
      eq(publications.rollId, rollId),
      ...(offerIds.length > 0
        ? [inArray(publications.offerId, offerIds), inArray(publications.targetOfferId, offerIds)]
        : [])
    ];
    return this.db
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
  }

  /** Publications that list or promote an offer, for offer detail. */
  listForOffer(offerId: string): PublicationSummaryRow[] {
    const publicationRows = this.db
      .select()
      .from(publications)
      .where(or(eq(publications.offerId, offerId), eq(publications.targetOfferId, offerId)))
      .orderBy(desc(publications.createdAt), desc(publications.id))
      .all();
    const publicationLookups = this.publicationLookups(publicationRows);
    return publicationRows.map((publication) => this.toPublicationSummary(publication, publicationLookups));
  }

  /** Linked publications for campaign variant rows, in join order. */
  listForVariants(variantIds: string[]): VariantPublicationLinkRow[] {
    if (variantIds.length === 0) return [];
    return this.db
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
  }

  /** Linked publications for a public landing variant, in join order. */
  listForLandingVariant(variantId: string): LandingPublicationRow[] {
    return this.db
      .select({
        id: publications.id,
        status: publications.status,
        url: publications.url,
        referralTag: publications.referralTag,
        channel: publications.channel
      })
      .from(campaignVariantPublications)
      .innerJoin(publications, eq(publications.id, campaignVariantPublications.publicationId))
      .where(eq(campaignVariantPublications.variantId, variantId))
      .all();
  }

  assertPublication(publicationId: string): void {
    const row = this.db
      .select({ id: publications.id })
      .from(publications)
      .where(eq(publications.id, publicationId))
      .get();
    if (!row) throw new StoreError(`no publication with id "${publicationId}"`);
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

  private assertOffer(offerId: string): void {
    const row = this.db.select({ id: offers.id }).from(offers).where(eq(offers.id, offerId)).get();
    if (!row) throw new StoreError(`no offer with id "${offerId}"`);
  }

  private assertRoll(rollId: string): void {
    const row = this.db.select({ id: rolls.id }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
  }
}
