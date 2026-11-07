import { ENGINE_VERSION } from './version.js';

/**
 * Interim from → current engineVersion pairs whose generated scene JSON (artwork
 * fields) and SVG are proven identical by frozen goldens under
 * `fixtures/engine-compat/<from>/`. Never infer compatibility from semver ranges.
 * PAT-83 destination: pin each roll to a retained historical engine (follow-up).
 */
export const CERTIFIED_ENGINE_PAIRS = [{ from: '1.0.0', to: '1.1.0' }] as const;

export type CertifiedEnginePair = (typeof CERTIFIED_ENGINE_PAIRS)[number];

export const MCP_RERENDER_RECOVERY_HINT = 'omit width to retrieve stored PNG';
export const CLI_RERENDER_RECOVERY_HINT = 'Drop --width for the stored PNG.';

export function canRerenderRoll(storedEngine: string, currentEngine: string = ENGINE_VERSION): boolean {
  if (storedEngine === currentEngine) return true;
  return CERTIFIED_ENGINE_PAIRS.some((pair) => pair.from === storedEngine && pair.to === currentEngine);
}

export class UnverifiedEngineError extends Error {
  readonly rollId: string;
  readonly storedEngine: string;
  readonly currentEngine: string;
  readonly width: number;

  constructor(input: {
    rollId: string;
    storedEngine: string;
    currentEngine?: string;
    width: number;
    recoveryHint: string;
  }) {
    const currentEngine = input.currentEngine ?? ENGINE_VERSION;
    super(
      `Cannot re-render roll ${input.rollId} at width ${input.width}: stored engine ${input.storedEngine} is not a certified pair with this engine (${currentEngine}). ${input.recoveryHint}`
    );
    this.name = 'UnverifiedEngineError';
    this.rollId = input.rollId;
    this.storedEngine = input.storedEngine;
    this.currentEngine = currentEngine;
    this.width = input.width;
  }
}

export function assertCanRerenderRoll(input: {
  rollId: string;
  storedEngine: string;
  currentEngine?: string;
  width: number;
  recoveryHint: string;
}): void {
  if (canRerenderRoll(input.storedEngine, input.currentEngine ?? ENGINE_VERSION)) return;
  throw new UnverifiedEngineError(input);
}
