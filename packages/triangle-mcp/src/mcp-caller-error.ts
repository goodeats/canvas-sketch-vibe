import { RecipeError } from '@canvas-sketch-vibe/triangle-core';

/**
 * Expected caller / upstream failure for an MCP tool (validation, not-found,
 * non-2xx fetch, timeout, size cap). Returned as `isError: true`; not a Sentry
 * exception (PAT-490).
 */
export class McpCallerError extends Error {
  readonly mcpCallerFacing = true as const;

  constructor(message: string) {
    super(message);
    this.name = 'McpCallerError';
  }
}

/** Error class names that are caller-facing for MCP tools (PAT-490). */
export const MCP_CALLER_FACING_ERROR_NAMES = [
  'McpCallerError',
  'RecipeError',
  'StoreError',
  'SafeFetchError',
  'GifDecodeError',
  'SequenceFrameError',
  'MissingEngineError',
  'UnresolvedEnginePinError'
] as const;

const callerFacingNames = new Set<string>(MCP_CALLER_FACING_ERROR_NAMES);

/** True when the failure should be an MCP tool error, not a Sentry issue. */
export function isMcpCallerFacingError(error: unknown): error is Error {
  if (!(error instanceof Error)) return false;
  if (error instanceof McpCallerError) return true;
  if ((error as { mcpCallerFacing?: unknown }).mcpCallerFacing === true) return true;
  return callerFacingNames.has(error.name);
}

/** Re-throw core/assert failures as caller-facing MCP tool errors. */
export function runCallerAssert(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    if (isMcpCallerFacingError(error)) throw error;
    if (error instanceof Error) throw new McpCallerError(error.message);
    throw error;
  }
}

export function callerFacingMessage(error: Error): string {
  if (error instanceof RecipeError || error.name === 'RecipeError') {
    return `invalid recipe:\n${error.message}`;
  }
  return error.message;
}

export function noteMcpCallerError(error: Error): void {
  console.warn(`triangle mcp: ${error.name}: ${callerFacingMessage(error)}`);
}
