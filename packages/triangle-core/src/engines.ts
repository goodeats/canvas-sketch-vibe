import { generateV1_0_0 } from './engines/v1-0-0.js';
import { generateV1_1_0 } from './engines/v1-1-0.js';
import type { Recipe } from './recipe/parse-recipe.js';
import type { Scene } from './scene.js';
import { ENGINE_VERSION } from './version.js';

export const MCP_RERENDER_RECOVERY_HINT = 'omit width to retrieve stored PNG';
export const CLI_RERENDER_RECOVERY_HINT = 'Drop --width for the stored PNG.';

type EngineGenerate = (recipe: Recipe, seed: string) => Scene;

/**
 * Exact released implementations. Keys are literal SemVer strings — never ranges.
 * Adding a version means a new frozen file plus a row here; never retarget an old key.
 */
const releasedEngines = {
  '1.0.0': generateV1_0_0,
  '1.1.0': generateV1_1_0
} as const satisfies Record<string, EngineGenerate>;

export type ReleasedEngineVersion = keyof typeof releasedEngines;

export const RELEASED_ENGINE_VERSIONS = Object.keys(releasedEngines) as ReleasedEngineVersion[];

export function isReleasedEngine(engineVersion: string): engineVersion is ReleasedEngineVersion {
  return Object.hasOwn(releasedEngines, engineVersion);
}

export class MissingEngineError extends Error {
  readonly storedEngine: string;
  readonly currentEngine: string;
  readonly available: readonly string[];
  readonly rollId?: string;
  readonly width?: number;

  constructor(input: {
    storedEngine: string;
    currentEngine?: string;
    rollId?: string;
    width?: number;
    recoveryHint?: string;
  }) {
    const currentEngine = input.currentEngine ?? ENGINE_VERSION;
    const available = RELEASED_ENGINE_VERSIONS.join(', ');
    const recovery = input.recoveryHint ? ` ${input.recoveryHint}` : '';
    const resize =
      input.rollId !== undefined && input.width !== undefined
        ? `Cannot re-render roll ${input.rollId} at width ${input.width}: pinned engine ${input.storedEngine} is not retained in this build (available: ${available}; current ${currentEngine}).${recovery}`
        : `Engine version ${input.storedEngine} is not retained in this build (available: ${available}; current ${currentEngine}).`;
    super(resize);
    this.name = 'MissingEngineError';
    this.storedEngine = input.storedEngine;
    this.currentEngine = currentEngine;
    this.available = RELEASED_ENGINE_VERSIONS;
    this.rollId = input.rollId;
    this.width = input.width;
  }
}

export function assertReleasedEngine(
  engineVersion: string,
  rerender?: { rollId: string; width: number; recoveryHint: string }
): asserts engineVersion is ReleasedEngineVersion {
  if (isReleasedEngine(engineVersion)) return;
  throw new MissingEngineError({ storedEngine: engineVersion, ...rerender });
}

/** Run the exact retained implementation. Never substitutes current, same-major, or a certified pair. */
export function runReleasedEngine(engineVersion: string, recipe: Recipe, seed: string): Scene {
  assertReleasedEngine(engineVersion);
  return releasedEngines[engineVersion](recipe, seed);
}
