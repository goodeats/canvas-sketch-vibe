/**
 * Pure seed-mode helpers for frame sequences. No Node imports, so the browser
 * (Lab flipbook) can import them from the package root.
 */

/** `stable` reuses one seed for every frame; `boil` derives a new one per frame. */
export type SeedMode = 'stable' | 'boil';

export const SEED_MODES = ['stable', 'boil'] as const;

/**
 * Seed used to generate one frame. `stable` returns `baseSeed` unchanged, so
 * geometry holds still. `boil` appends the frame index, so every frame re-rolls
 * position, size and rotation while staying deterministic for the same input.
 */
export function frameSeed(baseSeed: string, index: number, mode: SeedMode): string {
  if (mode === 'stable') return baseSeed;
  return `${baseSeed}:boil:${index}`;
}
