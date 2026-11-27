import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import { type CreateServerOptions, createServer } from './create-server.js';

/**
 * Stateless Streamable HTTP handler: a fresh `createServer()` instance serves every request.
 *
 * `maxRequestBodySize` is intentionally not set: the MCP SDK's 4 MiB default
 * (see `MCP_HTTP_MAX_REQUEST_BODY_BYTES`) rejects larger bodies with 413 before `sequence`
 * runs. Inline base64 frames share that budget with the JSON, so clients send https URL frames
 * for larger sets. Do not raise the cap without a documented payload plan.
 */
export function createHttpHandler(options: CreateServerOptions = {}): McpHttpHandler {
  return createMcpHandler(() => createServer({ ...options, remote: true }), {
    onerror: (error) => console.error(`triangle mcp: ${error.message}`)
  });
}
