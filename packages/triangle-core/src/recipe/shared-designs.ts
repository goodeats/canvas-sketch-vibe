import { z } from 'zod';
import { stripDesignListMeta, topmostVisibleEntry } from './schema-design-lists.js';
import { designs } from './schema-layers.js';
import type { RecipeV1, RecipeV1Input } from './schema-v1.js';

const reference = z.strictObject({
  $ref: z.strictObject({ layer: z.union([z.int().nonnegative(), z.string().min(1)]) })
});
type Layer = RecipeV1Input['layers'][number];
type Defaults = Partial<Layer['designs']>;
export type SharedRecipeInput = Omit<RecipeV1Input, 'layers'> & {
  designs?: Defaults;
  layers: Array<
    Omit<Layer, 'designs'> & { designs?: { [K in keyof Defaults]?: Defaults[K] | z.input<typeof reference> } }
  >;
};

const slots = z.record(z.string(), z.unknown());
const layersSchema = z
  .array(z.looseObject({ name: z.string().optional(), designs: slots.optional() }))
  .max(8);
function isRef(value: unknown) {
  return typeof value === 'object' && value !== null && '$ref' in value;
}
const source = Symbol('shared recipe source');
export function hasSharedDesigns(recipe: RecipeV1) {
  return (
    source in recipe ||
    'designs' in recipe ||
    recipe.layers.some((layer) => Object.values(layer.designs).some(isRef))
  );
}

// Keep engine consumers on the fully validated layer shape while JSON carries only authored slots.
export function preserveSource(recipe: RecipeV1, input: Record<string, unknown>) {
  const snapshot = structuredClone(source in input ? input[source] : input);
  Object.defineProperties(recipe, {
    [source]: { value: snapshot, enumerable: true },
    toJSON: { value: () => structuredClone(snapshot) }
  });
}

export function expandDesigns(input: Record<string, unknown>): Record<string, unknown> {
  if (source in input) return expandDesigns(input[source] as Record<string, unknown>);
  if (!('designs' in input) && !Array.isArray(input.layers)) return input;
  const parsed = layersSchema.safeParse(input.layers);
  if (!parsed.success) return input;
  const layers = parsed.data;
  if (!('designs' in input) && !layers.some((layer) => Object.values(layer.designs ?? {}).some(isRef)))
    return input;
  const { designs: root, ...rest } = input;
  const defaults = root === undefined ? {} : slots.parse(root);
  function fail(path: (string | number)[], message: string): never {
    throw new z.ZodError([{ code: 'custom', path, message }]);
  }
  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.hasOwn(designs.shape, key)) fail(['designs', key], 'Unknown default design');
    if (value === undefined) continue;
    const result = designs.shape[key as keyof Defaults].safeParse(value);
    if (!result.success) fail(['designs', key], z.prettifyError(result.error));
  }
  function visible(key: string, stack: unknown) {
    if (!Array.isArray(stack)) return undefined;
    const top = topmostVisibleEntry(stack.filter((entry) => entry && typeof entry === 'object'));
    if (top) return key === 'palette' ? top.colors : stripDesignListMeta(top);
    return undefined;
  }
  function resolve(index: number, key: string, seen: number[] = []): unknown {
    const path = ['layers', index, 'designs', key];
    if (seen.includes(index)) fail(path, 'Design reference cycle');
    const local = layers[index]?.designs ?? {};
    const value = local[key];
    if (value === undefined) {
      // A local singular replaces the entire inherited stack. A local stack keeps
      // the inherited all-hidden fallback, except paints which require basis none.
      if (key.endsWith('s') && local[key.slice(0, -1)] !== undefined) return undefined;
      if (
        (key === 'fill' || key === 'stroke') &&
        (local[key + 's'] !== undefined || (defaults[key] === undefined && defaults[key + 's'] !== undefined))
      )
        return { basis: 'none' };
      return defaults[key];
    }
    if (!isRef(value)) return value;
    const ref = reference.safeParse(value);
    if (!ref.success) fail(path, 'Expected { $ref: { layer: index or name } }');
    const target = ref.data.$ref.layer;
    const matches = layers.flatMap((layer, i) =>
      (typeof target === 'number' ? i === target : layer.name === target) ? [i] : []
    );
    const to = matches[0];
    if (to === undefined) fail(path, `Missing target layer ${target}`);
    if (matches.length > 1) fail(path, `Ambiguous layer name ${target}`);
    if (to === index) fail(path, 'Design cannot reference itself');
    const chain = [...seen, index];
    const stackKey = key + 's';
    if (key !== 'fill' && key !== 'stroke' && Object.hasOwn(designs.shape, stackKey)) {
      const active = visible(key, resolve(to, stackKey, []));
      if (active !== undefined) return active;
    }
    const resolved = resolve(to, key, chain);
    if (resolved === undefined && Object.hasOwn(designs.shape, key)) {
      const fallback = designs.shape[key as keyof Defaults].safeParse(undefined);
      if (fallback.success && fallback.data !== undefined) return fallback.data;
    }
    if (resolved === undefined) fail(path, `Layer ${target} has no ${key} design`);
    return resolved;
  }
  return {
    ...rest,
    layers: layers.map((layer, i) => {
      const values = { ...layer.designs };
      for (const key of Object.keys(designs.shape)) {
        const value = resolve(i, key);
        if (value !== undefined) values[key] = value;
      }
      for (const key of ['palette', 'layout', 'size']) {
        if (values[key] === undefined) values[key] = visible(key, values[key + 's']);
      }
      return { ...layer, designs: values };
    })
  };
}
