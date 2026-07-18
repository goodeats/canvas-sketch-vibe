/**
 * Bundled example sketches live under sketches/examples/.
 * User-created sketches live under sketches/my/ (gitignored).
 * Reference-only (not seeded in the app): default-new-sketch.json — run npm run sync:default-new-sketch.
 * When adding a new bundled example, append its id here.
 */
export const SEEDED_SKETCH_IDS = [
  'scripted-starburst',
  'bands-triangle-field',
  'burst-triangle-field',
  'triangle-field-v2',
  'triangle-field-v1'
] as const;

export type SeededSketchId = (typeof SEEDED_SKETCH_IDS)[number];

export function isSeededSketchId(id: string): boolean {
  return (SEEDED_SKETCH_IDS as readonly string[]).includes(id);
}
