import { RecipeError } from '@canvas-sketch-vibe/triangle-core';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { describe, expect, it, vi } from 'vitest';
import {
  callerFacingMessage,
  isMcpCallerFacingError,
  McpCallerError,
  runCallerAssert
} from '../src/mcp-caller-error.js';
import { SafeFetchError } from '../src/safe-https-fetch.js';
import { withRecipeErrors } from '../src/server-helpers.js';

describe('McpCallerError', () => {
  it('marks validation and upstream failures as caller-facing', () => {
    expect(isMcpCallerFacingError(new McpCallerError('bad input'))).toBe(true);
    expect(isMcpCallerFacingError(new SafeFetchError('GIF fetch returned HTTP 403'))).toBe(true);
    expect(isMcpCallerFacingError(new StoreError('no stored recipe "green-field"'))).toBe(true);
    expect(isMcpCallerFacingError(new RecipeError('layers.0 invalid'))).toBe(true);
    expect(isMcpCallerFacingError(new Error('boom'))).toBe(false);
  });

  it('wraps plain assert failures as McpCallerError', () => {
    expect(() =>
      runCallerAssert(() => {
        throw new Error('triangle retile_gif: width must be an integer from 64 to 4096');
      })
    ).toThrow(McpCallerError);
  });
});

describe('withRecipeErrors caller-facing mapping', () => {
  it('returns isError for McpCallerError instead of throwing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const handler = withRecipeErrors(async () => {
      throw new McpCallerError('triangle retile_gif: pass exactly one of "url" or "uploadId"');
    });
    const result = await handler({}, { mcpReq: { signal: new AbortController().signal } });
    expect(result).toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'triangle retile_gif: pass exactly one of "url" or "uploadId"'
        }
      ]
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('maps RecipeError to invalid recipe isError text', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const handler = withRecipeErrors(() => {
      throw new RecipeError('layers required');
    });
    const result = handler({}, { mcpReq: { signal: new AbortController().signal } });
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: callerFacingMessage(new RecipeError('layers required')) }]
    });
    warn.mockRestore();
  });

  it('maps StoreError and SafeFetchError to isError without throwing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storeHandler = withRecipeErrors(() => {
      throw new StoreError('no stored recipe "green-field"');
    });
    expect(storeHandler({}, {})).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'no stored recipe "green-field"' }]
    });

    const fetchHandler = withRecipeErrors(async () => {
      throw new SafeFetchError('triangle retile_gif: GIF fetch returned HTTP 403');
    });
    await expect(fetchHandler({}, {})).resolves.toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'triangle retile_gif: GIF fetch returned HTTP 403' }]
    });
    warn.mockRestore();
  });

  it('rethrows AbortError and unexpected Errors', async () => {
    const abortHandler = withRecipeErrors(() => {
      throw new DOMException('This operation was aborted', 'AbortError');
    });
    try {
      abortHandler({}, {});
      expect.fail('expected AbortError');
    } catch (error) {
      expect(error).toMatchObject({ name: 'AbortError' });
    }

    const boomHandler = withRecipeErrors(async () => {
      throw new Error('database disk image is malformed');
    });
    await expect(boomHandler({}, {})).rejects.toThrow('database disk image is malformed');
  });
});
