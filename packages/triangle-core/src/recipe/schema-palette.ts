import { z } from 'zod';
import { hexColor } from './schema-primitives.js';

/**
 * Weighted palette color (engine 2.13.0). `palette-random` picks by cumulative
 * weight with one RNG draw (`u * totalWeight`). `palette-selected` and
 * `palette-loop*` use color order and ignore weights. Pins before 2.13.0 reject
 * object entries.
 */
export const weightedPaletteEntry = z
  .strictObject({
    color: hexColor,
    weight: z
      .number()
      .finite()
      .positive()
      .describe(
        'Positive finite weight for palette-random (engine 2.13.0). Plain hex strings count as weight 1.'
      )
  })
  .describe(
    'Weighted palette color (engine 2.13.0). palette-random picks by cumulative weight with one RNG draw; palette-selected and palette-loop* use color order and ignore weights. Pins before 2.13.0 reject object entries.'
  );

/** One palette slot: plain `#rrggbb` (weight 1) or `{ color, weight }`. */
export const paletteEntry = z.union([hexColor, weightedPaletteEntry]);

export type WeightedPaletteEntry = z.infer<typeof weightedPaletteEntry>;
export type PaletteEntry = z.infer<typeof paletteEntry>;

/**
 * Runtime palette list. Validates `#rrggbb` and `{ color, weight }` entries.
 * Typed as `string[]` so frozen engines that expect hex arrays keep compiling;
 * engine 2.13.0 reads entries through {@link asPaletteEntries}.
 */
export const paletteColors: z.ZodType<string[]> = z.array(paletteEntry).min(1) as unknown as z.ZodType<
  string[]
>;

/** Reinterpret a typed hex palette as runtime palette entries (may include weights). */
export function asPaletteEntries(palette: readonly string[]): readonly PaletteEntry[] {
  return palette as unknown as readonly PaletteEntry[];
}

/** True when any entry is a `{ color, weight }` object (engine 2.13.0+). */
export function paletteHasWeightedEntries(palette: readonly string[]): boolean {
  return asPaletteEntries(palette).some((entry) => typeof entry !== 'string');
}

/** Plain hex → weight 1; objects keep their weight. */
export function normalizePaletteEntries(
  palette: readonly PaletteEntry[]
): Array<{ color: string; weight: number }> {
  return palette.map((entry) =>
    typeof entry === 'string' ? { color: entry, weight: 1 } : { color: entry.color, weight: entry.weight }
  );
}

/** Ordered colors for palette-selected / palette-loop* (weights ignored). */
export function paletteEntryColors(palette: readonly PaletteEntry[]): string[] {
  return normalizePaletteEntries(palette).map((entry) => entry.color);
}

/**
 * Weighted pick using one already-drawn unit float in [0, 1).
 * Equal weights match `items[Math.floor(u * items.length)]`.
 */
export function pickWeightedPaletteColor(palette: readonly PaletteEntry[], unitFloat: number): string {
  const entries = normalizePaletteEntries(palette);
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let cursor = unitFloat * totalWeight;
  for (const entry of entries) {
    cursor -= entry.weight;
    if (cursor < 0) return entry.color;
  }
  return entries[entries.length - 1]!.color;
}
