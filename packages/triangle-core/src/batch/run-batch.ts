import { setImmediate } from 'node:timers/promises';
import { createStream } from '../engines/rng-v1-0-0.js';
import {
  assertEngineFeatureGates,
  assertItemBudget,
  ENGINE_VERSION,
  generate,
  parseRecipe,
  renderSvg
} from '../index.js';
import { renderPng } from '../render/render-png.js';
import type { ParamDiff, RecipeStore } from '../store/index.js';
import {
  coerceSweepValue,
  resolveTarget,
  type SweepValue,
  setTarget,
  splitSweepPath
} from '../sweep/sweep.js';
import { type BatchSpec, parseBatchSpec } from './spec.js';

type Spec = ReturnType<typeof parseBatchSpec>;
type Axis = Spec['axes'][number];
type Changes = Record<string, SweepValue>;
const lengthOf = (a: Axis) => ('values' in a ? a.values.length : a.range.steps);

function axisValue(axis: Axis, i: number): SweepValue {
  if ('values' in axis) return axis.values[i] as SweepValue;
  const { from, to, steps } = axis.range;
  return i === 0 ? from : i === steps - 1 ? to : from + ((to - from) * i) / (steps - 1);
}

// Index the product directly so even huge ranges cost nothing before the cap check.
function expansion(spec: Spec) {
  const { axes, mode, randomSample, max, overrides } = spec;
  const first = axes[0] ? lengthOf(axes[0]) : 0;
  if (mode === 'zip' && axes.some((a) => lengthOf(a) !== first))
    throw new Error('zip axes must have equal lengths');
  const size =
    randomSample?.count ?? (mode === 'zip' || !first ? first : axes.reduce((n, a) => n * lengthOf(a), 1));
  const combos = size + overrides.length;
  if (combos > max)
    throw Object.assign(new Error(JSON.stringify({ error: 'too_many_variants', combos, max })), {
      error: 'too_many_variants',
      combos,
      max
    });
  const random = createStream(randomSample?.seed ?? '', 0, 'position');
  const reversed = [...axes].reverse();
  const variants = Array.from({ length: size }, (_, index) => {
    let cursor = index;
    const entries = reversed.map((axis) => {
      const length = lengthOf(axis);
      const i = mode === 'random' ? random.int(0, length - 1) : mode === 'zip' ? index : cursor % length;
      cursor = Math.floor(cursor / length);
      return [axis.path, axisValue(axis, i)] as const;
    });
    return Object.fromEntries(entries.reverse());
  });
  return [...variants, ...overrides];
}

export function planBatch(input: BatchSpec, getStore: () => Pick<RecipeStore, 'getRevision'>) {
  const spec = parseBatchSpec(input);
  const changes = expansion(spec);
  const ref = typeof spec.base === 'string' ? spec.base : undefined;
  const suffix = ref?.match(/@(\d+)$/);
  const stored = ref
    ? getStore().getRevision(
        suffix ? ref.slice(0, -suffix[0].length) : ref,
        suffix ? Number(suffix[1]) : undefined
      )
    : undefined;
  const engineVersion = stored?.engineVersion ?? ENGINE_VERSION;
  const base = (stored?.recipe ?? parseRecipe(spec.base)) as unknown as Record<string, unknown>;
  const paths = new Set([...spec.axes.map((a) => a.path), ...spec.overrides.flatMap((o) => Object.keys(o))]);
  const targets = new Map(
    Array.from(paths, (path) => {
      const segments = splitSweepPath(path);
      const current = resolveTarget(base, segments, path);
      return [path, { segments, current: coerceSweepValue(current, current, path) }] as const;
    })
  );
  function variant(values: Changes, index: number) {
    const next = structuredClone(base);
    const paramDiff: ParamDiff = [];
    for (const [path, raw] of Object.entries(values)) {
      const target = targets.get(path);
      if (!target) throw new Error(`Unknown path ${path}`);
      const { segments, current } = target;
      const value = coerceSweepValue(current, raw, path);
      if (value === current) continue;
      setTarget(next, segments, path, value);
      paramDiff.push({ path, value, base: current });
    }
    const recipe = parseRecipe(next);
    assertItemBudget(recipe);
    assertEngineFeatureGates(recipe, engineVersion);
    const seeds = spec.seeds;
    const seed =
      seeds.mode === 'fixed'
        ? seeds.seed
        : seeds.mode === 'list'
          ? seeds.values[index % seeds.values.length]
          : `${seeds.seed ?? spec.randomSample?.seed ?? spec.name}:${index}`;
    if (!seed) throw new Error('Missing seed');
    return { recipe, seed, paramDiff, index };
  }
  return { stored, engineVersion, spec, changes, variant };
}

type Plan = ReturnType<typeof planBatch>;
type Variant = ReturnType<Plan['variant']>;
export interface BatchOptions {
  source?: string;
  agent?: string;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}
export interface BatchResult {
  batchId: string;
  name: string;
  count: number;
  skipped: number;
  skippedSample: { index: number; reason: string }[];
  reviewUrl: string;
}

async function execute<T>(
  plan: Plan,
  prepare: (v: Variant) => T,
  save: (result: T) => void,
  opts: BatchOptions
) {
  let count = 0;
  const skippedSample: BatchResult['skippedSample'] = [];
  for (const [index, values] of plan.changes.entries()) {
    if (opts.signal) await setImmediate();
    opts.signal?.throwIfAborted();
    let prepared: { result: T } | undefined;
    try {
      prepared = { result: prepare(plan.variant(values, index)) };
    } catch (error) {
      if (skippedSample.length < 5)
        skippedSample.push({
          index,
          reason: (error instanceof Error ? error.message : String(error)).slice(0, 120)
        });
    }
    // Storage failures must surface, even when a single bad render can be skipped.
    if (prepared) {
      save(prepared.result);
      count++;
    }
    opts.onProgress?.(index + 1, plan.changes.length);
  }
  return { count, skipped: plan.changes.length - count, skippedSample };
}

export async function previewBatch(plan: Plan) {
  const sampleDiffs: ParamDiff[] = [];
  const { count, skipped } = await execute(
    plan,
    (v) => v.paramDiff,
    (diff) => {
      if (sampleDiffs.length < 5) sampleDiffs.push(diff);
    },
    {}
  );
  return { count, skipped, sampleDiffs };
}

function render(plan: Plan, v: Variant) {
  const scene = generate(v.recipe, v.seed, plan.engineVersion);
  const svg = renderSvg(scene);
  return { ...v, scene, svg, png: renderPng(svg) };
}

export function renderBatch(
  plan: Plan,
  save: (frame: ReturnType<typeof render>) => void,
  opts: BatchOptions = {}
) {
  return execute(plan, (v) => render(plan, v), save, opts);
}

export async function runBatch(
  store: RecipeStore,
  input: BatchSpec,
  opts: BatchOptions = {}
): Promise<BatchResult> {
  opts.signal?.throwIfAborted();
  const plan = planBatch(input, () => store);
  const { spec, stored, engineVersion } = plan;
  const { id: batchId } = store.createBatch({
    name: spec.name,
    notes: spec.notes ?? '',
    source: opts.source ?? 'script',
    agent: opts.agent ?? null,
    baseRecipeId: stored?.recipeId ?? null,
    baseRevision: stored?.revision ?? null,
    spec
  });
  const summary = await renderBatch(
    plan,
    ({ recipe, scene, png, paramDiff, seed }) => {
      const { revision } = store.saveRecipe(recipe, { name: `batch-${batchId}`, engineVersion });
      store.addRoll({
        revisionId: revision.revisionId,
        batchId,
        paramDiff,
        triageStatus: 'unreviewed',
        seed,
        engineVersion,
        itemCount: scene.items.length,
        png,
        pngWidth: recipe.canvas.width,
        scene
      });
    },
    opts
  );
  const root = (process.env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, '');
  return { batchId, name: spec.name, ...summary, reviewUrl: `${root}/batches/${batchId}` };
}
