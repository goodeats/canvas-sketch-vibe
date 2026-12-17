import {
  assertEngineFeatureGates,
  engineVersionAtLeast,
  type Recipe
} from '@canvas-sketch-vibe/triangle-core';
import { ENGINE_RELEASES, type EngineReleaseInfo } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { parseLabDraft, type RecipeDraft } from './lab-draft';

const legacyChecks: Record<string, ((recipe: Recipe) => boolean) | undefined> = {
  'match-stroke': (recipe) => recipe.layers.some(({ designs }) => designs.fill.basis === 'match-stroke'),
  'multiple-layers': (recipe) =>
    recipe.layers.length > 1 ||
    recipe.layers.some(({ opacity, blend }) => (opacity ?? 1) !== 1 || (blend ?? 'normal') !== 'normal'),
  'layer-frame': (recipe) => recipe.layers.some(({ frame }) => frame !== undefined),
  'pixel-basis': (recipe) =>
    recipe.layers.some(({ designs }) => designs.fill.basis === 'pixel' || designs.stroke.basis === 'pixel'),
  tessellate: (recipe) => recipe.layers.some(({ designs }) => designs.layout.style === 'tessellate'),
  'line-width-range': (recipe) => recipe.layers.some(({ designs }) => typeof designs.line.width === 'object'),
  'color-range': (recipe) =>
    recipe.layers.some(({ designs }) => designs.fill.basis === 'range' || designs.stroke.basis === 'range'),
  'match-stroke-range': (recipe) =>
    recipe.layers.some(
      ({ designs }) => designs.fill.basis === 'match-stroke' && designs.stroke.basis === 'range'
    ),
  'pixel-placement': (recipe) => recipe.layers.some(({ designs }) => designs.placement !== undefined),
  'base-scene': (recipe) => recipe.base !== undefined,
  'pixel-tone': (recipe) => recipe.layers.some(({ designs }) => designs.tone !== undefined),
  'placement-sample': (recipe) =>
    recipe.layers.some(({ designs }) => {
      const sample = designs.placement?.sample;
      return sample !== undefined && sample !== 'centroid';
    }),
  'tessellate-north': (recipe) =>
    recipe.layers.some(
      ({ designs }) =>
        designs.layout.style === 'tessellate' &&
        designs.rotate.basis === 'defined' &&
        designs.rotate.value === 'N'
    )
};

const releases: readonly EngineReleaseInfo[] = ENGINE_RELEASES;

/** Historical capability tests plus the same pin policy used by generation. */
export function labEngineConflicts(draft: RecipeDraft): Map<string, string> {
  const conflicts = new Map<string, string>();
  let recipe: Recipe;
  try {
    recipe = parseLabDraft(draft);
  } catch {
    // Until the recipe parses, field-level issues have the actionable feedback.
    return conflicts;
  }

  const required = releases
    .filter(({ gates }) => gates.some((gate) => legacyChecks[gate]?.(recipe)))
    .reverse();
  for (const { version } of releases) {
    const olderThan = required.find((entry) => !engineVersionAtLeast(version, entry.version));
    if (olderThan) {
      conflicts.set(
        version,
        `This recipe requires engine ${olderThan.version} or later for ${olderThan.title.toLowerCase()}.`
      );
      continue;
    }

    try {
      assertEngineFeatureGates(recipe, version);
    } catch (error) {
      conflicts.set(
        version,
        error instanceof Error ? error.message : 'This recipe is incompatible with this engine.'
      );
    }
  }
  return conflicts;
}
