import { renderSvgV1_0_0 } from './engines/svg-v1-0-0.js';
import { renderSvgV1_1_0 } from './engines/svg-v1-1-0.js';
import { renderSvgV1_2_0 } from './engines/svg-v1-2-0.js';
import { renderSvgV1_3_0 } from './engines/svg-v1-3-0.js';
import { renderSvgV1_4_0 } from './engines/svg-v1-4-0.js';
import { renderSvgV1_5_0 } from './engines/svg-v1-5-0.js';
import { renderSvgV1_6_0 } from './engines/svg-v1-6-0.js';
import { renderSvgV1_7_0 } from './engines/svg-v1-7-0.js';
import { renderSvgV2_0_0 } from './engines/svg-v2-0-0.js';
import { renderSvgV2_1_0 } from './engines/svg-v2-1-0.js';
import { renderSvgV2_2_0 } from './engines/svg-v2-2-0.js';
import { renderSvgV2_3_0 } from './engines/svg-v2-3-0.js';
import { renderSvgV2_4_0 } from './engines/svg-v2-4-0.js';
import { renderSvgV2_5_0 } from './engines/svg-v2-5-0.js';
import { renderSvgV2_6_0 } from './engines/svg-v2-6-0.js';
import { renderSvgV2_7_0 } from './engines/svg-v2-7-0.js';
import { renderSvgV2_8_0 } from './engines/svg-v2-8-0.js';
import { renderSvgV2_9_0 } from './engines/svg-v2-9-0.js';
import { renderSvgV2_10_0 } from './engines/svg-v2-10-0.js';
import { renderSvgV2_11_0 } from './engines/svg-v2-11-0.js';
import { renderSvgV2_12_0 } from './engines/svg-v2-12-0.js';
import { renderSvgV2_13_0 } from './engines/svg-v2-13-0.js';
import { renderSvgV2_14_0 } from './engines/svg-v2-14-0.js';
import { renderSvgV2_15_0 } from './engines/svg-v2-15-0.js';
import { renderSvgV2_16_0 } from './engines/svg-v2-16-0.js';
import { renderSvgV2_17_0 } from './engines/svg-v2-17-0.js';
import { renderSvgV2_18_0 } from './engines/svg-v2-18-0.js';
import { renderSvgV2_19_0 } from './engines/svg-v2-19-0.js';
import { renderSvgV2_20_0 } from './engines/svg-v2-20-0.js';
import { renderSvgV2_21_0 } from './engines/svg-v2-21-0.js';
import { renderSvgV2_22_0 } from './engines/svg-v2-22-0.js';
import { generateV1_0_0 } from './engines/v1-0-0.js';
import { generateV1_1_0 } from './engines/v1-1-0.js';
import { generateV1_2_0 } from './engines/v1-2-0.js';
import { generateV1_3_0 } from './engines/v1-3-0.js';
import { generateV1_4_0 } from './engines/v1-4-0.js';
import { generateV1_5_0 } from './engines/v1-5-0.js';
import { generateV1_6_0 } from './engines/v1-6-0.js';
import { generateV1_7_0 } from './engines/v1-7-0.js';
import { generateV2_0_0 } from './engines/v2-0-0.js';
import { generateV2_1_0 } from './engines/v2-1-0.js';
import { generateV2_2_0 } from './engines/v2-2-0.js';
import { generateV2_3_0 } from './engines/v2-3-0.js';
import { generateV2_4_0 } from './engines/v2-4-0.js';
import { generateV2_5_0 } from './engines/v2-5-0.js';
import { generateV2_6_0 } from './engines/v2-6-0.js';
import { generateV2_7_0 } from './engines/v2-7-0.js';
import { generateV2_8_0 } from './engines/v2-8-0.js';
import { generateV2_9_0 } from './engines/v2-9-0.js';
import { generateV2_10_0 } from './engines/v2-10-0.js';
import { generateV2_11_0 } from './engines/v2-11-0.js';
import { generateV2_12_0 } from './engines/v2-12-0.js';
import { generateV2_13_0 } from './engines/v2-13-0.js';
import { generateV2_14_0 } from './engines/v2-14-0.js';
import { generateV2_15_0 } from './engines/v2-15-0.js';
import { generateV2_16_0 } from './engines/v2-16-0.js';
import { generateV2_17_0 } from './engines/v2-17-0.js';
import { generateV2_18_0 } from './engines/v2-18-0.js';
import { generateV2_19_0 } from './engines/v2-19-0.js';
import { generateV2_20_0 } from './engines/v2-20-0.js';
import { generateV2_21_0 } from './engines/v2-21-0.js';
import { generateV2_22_0 } from './engines/v2-22-0.js';
import type { Recipe } from './recipe/parse-recipe.js';
import type { Scene } from './scene.js';
import { ENGINE_VERSION } from './version.js';

export const MCP_RERENDER_RECOVERY_HINT = 'omit width to retrieve stored PNG';
export const CLI_RERENDER_RECOVERY_HINT = 'Drop --width for the stored PNG.';

/** Sentinel written by the revision-engine-version backfill when pin evidence is absent or conflicting. */
export const UNRESOLVED_ENGINE_PIN = 'unresolved';

type EngineGenerate = (recipe: Recipe, seed: string) => Scene;
type EngineSvg = (scene: Scene) => string;

/**
 * Exact released implementations. Keys are literal SemVer strings — never ranges.
 * Adding a version means a new frozen file plus a row here; never retarget an old key.
 */
const releasedEngines = {
  '1.0.0': generateV1_0_0,
  '1.1.0': generateV1_1_0,
  '1.2.0': generateV1_2_0,
  '1.3.0': generateV1_3_0,
  '1.4.0': generateV1_4_0,
  '1.5.0': generateV1_5_0,
  '1.6.0': generateV1_6_0,
  '1.7.0': generateV1_7_0,
  '2.0.0': generateV2_0_0,
  '2.1.0': generateV2_1_0,
  '2.2.0': generateV2_2_0,
  '2.3.0': generateV2_3_0,
  '2.4.0': generateV2_4_0,
  '2.5.0': generateV2_5_0,
  '2.6.0': generateV2_6_0,
  '2.7.0': generateV2_7_0,
  '2.8.0': generateV2_8_0,
  '2.9.0': generateV2_9_0,
  '2.10.0': generateV2_10_0,
  '2.11.0': generateV2_11_0,
  '2.12.0': generateV2_12_0,
  '2.13.0': generateV2_13_0,
  '2.14.0': generateV2_14_0,
  '2.15.0': generateV2_15_0,
  '2.16.0': generateV2_16_0,
  '2.17.0': generateV2_17_0,
  '2.18.0': generateV2_18_0,
  '2.19.0': generateV2_19_0,
  '2.20.0': generateV2_20_0,
  '2.21.0': generateV2_21_0,
  '2.22.0': generateV2_22_0
} as const satisfies Record<string, EngineGenerate>;

export type ReleasedEngineVersion = keyof typeof releasedEngines;

const releasedSvgs = {
  '1.0.0': renderSvgV1_0_0,
  '1.1.0': renderSvgV1_1_0,
  '1.2.0': renderSvgV1_2_0,
  '1.3.0': renderSvgV1_3_0,
  '1.4.0': renderSvgV1_4_0,
  '1.5.0': renderSvgV1_5_0,
  '1.6.0': renderSvgV1_6_0,
  '1.7.0': renderSvgV1_7_0,
  '2.0.0': renderSvgV2_0_0,
  '2.1.0': renderSvgV2_1_0,
  '2.2.0': renderSvgV2_2_0,
  '2.3.0': renderSvgV2_3_0,
  '2.4.0': renderSvgV2_4_0,
  '2.5.0': renderSvgV2_5_0,
  '2.6.0': renderSvgV2_6_0,
  '2.7.0': renderSvgV2_7_0,
  '2.8.0': renderSvgV2_8_0,
  '2.9.0': renderSvgV2_9_0,
  '2.10.0': renderSvgV2_10_0,
  '2.11.0': renderSvgV2_11_0,
  '2.12.0': renderSvgV2_12_0,
  '2.13.0': renderSvgV2_13_0,
  '2.14.0': renderSvgV2_14_0,
  '2.15.0': renderSvgV2_15_0,
  '2.16.0': renderSvgV2_16_0,
  '2.17.0': renderSvgV2_17_0,
  '2.18.0': renderSvgV2_18_0,
  '2.19.0': renderSvgV2_19_0,
  '2.20.0': renderSvgV2_20_0,
  '2.21.0': renderSvgV2_21_0,
  '2.22.0': renderSvgV2_22_0
} as const satisfies Record<ReleasedEngineVersion, EngineSvg>;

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

export class UnresolvedEnginePinError extends Error {
  readonly storedEngine = UNRESOLVED_ENGINE_PIN;

  constructor() {
    super(
      'Revision engine pin is unresolved: this row was saved before pins existed and its engine cannot be inferred from rolls or recipe JSON (absent or conflicting evidence). Inspect it, then upgrade to a retained engine.'
    );
    this.name = 'UnresolvedEnginePinError';
  }
}

export function assertReleasedEngine(
  engineVersion: string,
  rerender?: { rollId: string; width: number; recoveryHint: string }
): asserts engineVersion is ReleasedEngineVersion {
  if (engineVersion === UNRESOLVED_ENGINE_PIN) throw new UnresolvedEnginePinError();
  if (isReleasedEngine(engineVersion)) return;
  throw new MissingEngineError({ storedEngine: engineVersion, ...rerender });
}

/** Run the exact retained implementation. Never substitutes current, same-major, or a certified pair. */
export function runReleasedEngine(engineVersion: string, recipe: Recipe, seed: string): Scene {
  assertReleasedEngine(engineVersion);
  return releasedEngines[engineVersion](recipe, seed);
}

/** SVG for a generated scene using the renderer frozen with that scene's engine. */
export function renderReleasedSvg(scene: Scene): string {
  assertReleasedEngine(scene.engineVersion);
  return releasedSvgs[scene.engineVersion](scene);
}
