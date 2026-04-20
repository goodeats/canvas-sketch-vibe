/**
 * Sketch files shipped with the repo. Used by the client to group the sidebar:
 * starter sketches vs sketches created (or duplicated) by the user.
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
