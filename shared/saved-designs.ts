import { z } from 'zod';

/** Named palettes and private styles. */
export const SAVED_DESIGNS_API_PATH = '/api/saved-designs';

/** Library pages for named palettes (PAT-213 Part B). Never call this Presets. */
export const SAVED_DESIGNS_PATH = '/saved-designs';

export const SAVED_DESIGN_KIND_PALETTE = 'palette' as const;
export type SavedDesignApiKind = typeof SAVED_DESIGN_KIND_PALETTE | 'style';

export const PALETTE_NAME_MAX = 80;
export const PALETTE_COLORS_MAX = 64;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb color');

export interface PaletteSummary {
  id: string;
  kind: 'palette';
  name: string;
  colors: string[];
  createdAt: string;
  updatedAt: string;
  linkCount: number;
}

export interface PaletteApplyResult {
  palette: PaletteSummary;
  recipe: string;
  recipeId: string;
  layerIndex: number;
  mode: 'copy' | 'link';
  revision: number;
  engineVersion: string;
  created: boolean;
  colors: string[];
}

export type SavedDesignHttpResult =
  | {
      kind: 'json';
      status: number;
      body: unknown;
      allow?: string;
    }
  | {
      kind: 'empty';
      status: number;
    };

export class SavedDesignInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SavedDesignInputError';
  }
}

/** What a saved-design form action returns. Errors keep the entered values and show a message. */
export interface SavedDesignActionResult {
  ok: boolean;
  message: string;
}

export interface SavedDesignsApi {
  listJson(url: URL): SavedDesignHttpResult;
  getJson(id: string): SavedDesignHttpResult;
  createJson(body: unknown): SavedDesignHttpResult;
  patchJson(id: string, body: unknown): SavedDesignHttpResult;
  deleteJson(id: string): SavedDesignHttpResult;
  applyJson(id: string, body: unknown): SavedDesignHttpResult;
  /** Page helpers for `/saved-designs` (PAT-213). */
  list(): PaletteSummary[];
  find(id: string): PaletteSummary | null;
  rename(id: string, name: string): PaletteSummary;
  delete(id: string): void;
}

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(PALETTE_NAME_MAX, `Name must be ${PALETTE_NAME_MAX} characters or fewer.`);

const colorsSchema = z
  .array(hexColor)
  .min(1, 'Palette needs at least one #rrggbb color.')
  .max(PALETTE_COLORS_MAX, `Palette may have at most ${PALETTE_COLORS_MAX} colors.`);

const saveBodySchema = z.strictObject({
  kind: z.literal('palette').default('palette'),
  name: nameSchema,
  colors: colorsSchema
});

const patchBodySchema = z
  .strictObject({
    name: nameSchema.optional(),
    colors: colorsSchema.optional()
  })
  .refine((value) => value.name !== undefined || value.colors !== undefined, {
    message: 'Pass name and/or colors to update.'
  });

const applyBodySchema = z.strictObject({
  recipe: z.string().trim().min(1, 'recipe is required'),
  layerIndex: z.number().int().min(0).default(0),
  mode: z.enum(['copy', 'link']).default('copy')
});

export function parseSavePaletteBody(body: unknown): { kind: 'palette'; name: string; colors: string[] } {
  const parsed = saveBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new SavedDesignInputError(parsed.error.issues[0]?.message ?? 'Invalid palette body.');
  }
  return parsed.data;
}

export function parsePatchPaletteBody(body: unknown): { name?: string; colors?: string[] } {
  const parsed = patchBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new SavedDesignInputError(parsed.error.issues[0]?.message ?? 'Invalid palette patch.');
  }
  return parsed.data;
}

export function parseApplyPaletteBody(body: unknown): {
  recipe: string;
  layerIndex: number;
  mode: 'copy' | 'link';
} {
  const parsed = applyBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new SavedDesignInputError(parsed.error.issues[0]?.message ?? 'Invalid apply body.');
  }
  return parsed.data;
}

/** JSON API path for one saved design (Lab client / fetch). */
export function savedDesignPath(id: string): string {
  return `${SAVED_DESIGNS_API_PATH}/${encodeURIComponent(id)}`;
}

/** Library page path for one saved design. */
export function savedDesignPagePath(id: string): string {
  return `${SAVED_DESIGNS_PATH}/${encodeURIComponent(id)}`;
}

export function parseSavedDesignId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new SavedDesignInputError('Saved design id is required.');
  }
  return value.trim();
}

export function parseRenamePaletteForm(form: Record<string, unknown>): { name: string } {
  const patch = parsePatchPaletteBody({ name: form.name });
  if (!patch.name) throw new SavedDesignInputError('Name is required.');
  return { name: patch.name };
}

export function paletteLinkLabel(linkCount: number): string {
  if (linkCount === 1) return '1 live link';
  return `${linkCount} live links`;
}

export interface StyleSummary {
  kind: 'style';
  id: string;
  name: string;
  updatedAt: string;
  surface: NonNullable<import('@canvas-sketch-vibe/triangle-core').Recipe['surface']>;
  palette?: string;
}

export function listSavedStyles(api: SavedDesignsApi, requestUrl: string) {
  const url = new URL(requestUrl);
  url.searchParams.set('kind', 'style');
  const result = api.listJson(url);
  if (result.kind !== 'json' || result.status !== 200) throw new Error('Could not load styles.');
  return (result.body as { designs: StyleSummary[] }).designs;
}

export function findSavedDesign(api: SavedDesignsApi, id: string) {
  const result = api.getJson(id);
  if (result.kind !== 'json' || result.status !== 200) return null;
  const { design } = result.body as { design: PaletteSummary | StyleSummary };
  if (design.id !== id) return null;
  const palette = design.kind === 'style' && design.palette ? api.find(design.palette) : null;
  return design.kind === 'style' ? { ...design, linkedPalette: palette } : design;
}
