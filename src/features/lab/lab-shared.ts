import { expandDesigns } from '../../../packages/triangle-core/src/recipe/shared-designs';
import type { DesignStackKind } from './lab-design-stacks';
import { blankLayer, type DesignsDraft, type LayerDraft, type RecipeDraft } from './lab-draft';

export const OVERALL = 'overall';
type Slots = Record<string, unknown>;
export function slots(layer?: LayerDraft): Slots {
  return (layer?.designs ?? {}) as Slots;
}
export function target(recipe: RecipeDraft, value: unknown) {
  const ref = (value as { $ref?: { layer?: unknown } })?.$ref?.layer;
  return typeof ref === 'string'
    ? recipe.layers.findIndex((l) => l.name === ref)
    : typeof ref === 'number'
      ? ref
      : undefined;
}

export function expandedLayers(recipe: RecipeDraft) {
  try {
    return expandDesigns({ ...recipe }).layers as LayerDraft[];
  } catch {
    // Keep incomplete fields editable even while a default fails validation.
    return recipe.layers.map((layer) => {
      const designs: Slots = { ...recipe.designs, ...slots(layer) };
      for (const key of Object.keys(designs))
        if (target(recipe, designs[key]) !== undefined) delete designs[key];
      return { ...layer, designs: designs as unknown as DesignsDraft };
    });
  }
}

export function editorLayer(layer: LayerDraft): LayerDraft {
  return { ...layer, designs: { ...blankLayer().designs, ...layer.designs } };
}

// Only commit fields the editor changed. Other slots may be inherited or references.
export function authoredEdit(authored: LayerDraft, before: LayerDraft, after: LayerDraft) {
  const designs = { ...slots(authored) };
  for (const key of new Set([...Object.keys(slots(before)), ...Object.keys(slots(after))])) {
    const value = slots(after)[key];
    if (JSON.stringify(value) === JSON.stringify(slots(before)[key])) continue;
    if (value === undefined) delete designs[key];
    else designs[key] = value;
  }
  const next = { ...after, designs: designs as unknown as DesignsDraft };
  if (!authored.designs && !Object.keys(designs).length) Reflect.deleteProperty(next, 'designs');
  return next;
}

export function canLink(recipe: RecipeDraft, index: number, to: number, kind: DesignStackKind) {
  const key = kind.slice(0, -1);
  const seen = new Set([index]);
  const pending = [to];
  while (pending.length) {
    const i = pending.pop() as number;
    if (seen.has(i) || !recipe.layers[i]) return false;
    seen.add(i);
    const local = slots(recipe.layers[i]);
    const refs = [target(recipe, local[key]), target(recipe, local[kind])];
    for (const ref of new Set(refs)) if (ref !== undefined) pending.push(ref);
  }
  return true;
}

export function changeSource(layer: LayerDraft, kind: DesignStackKind, source?: LayerDraft, to?: number) {
  const designs = { ...slots(layer) };
  const key = kind.slice(0, -1);
  delete designs[key];
  delete designs[kind];
  if (source) {
    const values = slots(source);
    if (to === undefined) {
      for (const field of [key, kind])
        if (values[field] !== undefined) designs[field] = structuredClone(values[field]);
    } else {
      const field = (kind === 'fills' || kind === 'strokes') && values[kind] !== undefined ? kind : key;
      designs[field] = { $ref: { layer: to } };
    }
  }
  return { ...layer, designs: designs as unknown as DesignsDraft };
}

// Track the original layer identity through insertion, rename, reorder and filtering.
// Detach a removed target at its last resolved value.
export function remapLayers(
  recipe: RecipeDraft,
  layers: LayerDraft[],
  origins = layers.map((l) => recipe.layers.indexOf(l))
): RecipeDraft {
  let expanded: LayerDraft[] | undefined;
  return {
    ...recipe,
    layers: layers.map((layer, i) => {
      let changes: Slots | undefined;
      for (const [key, value] of Object.entries(slots(layer))) {
        const old = target(recipe, value);
        if (old === undefined || old < 0) continue;
        const next = origins.indexOf(old);
        const name = recipe.layers[old]?.name;
        if (
          next >= 0 &&
          (typeof (value as { $ref: { layer: unknown } }).$ref.layer === 'number'
            ? next === old
            : layers[next].name === name && layers.filter((l) => l.name === name).length === 1)
        )
          continue;
        changes ??= { ...slots(layer) };
        if (next >= 0) changes[key] = { $ref: { layer: next } };
        else {
          expanded ??= expandedLayers(recipe);
          changes[key] = slots(expanded[origins[i]])[key];
        }
      }
      return changes ? { ...layer, designs: changes as unknown as DesignsDraft } : layer;
    })
  };
}
