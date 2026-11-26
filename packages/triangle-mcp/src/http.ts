import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import { type CreateServerOptions, createServer } from './create-server.js';

/** Stateless Streamable HTTP handler: a fresh `createServer()` instance serves every request. */
export function createHttpHandler(options: CreateServerOptions = {}): McpHttpHandler {
  return createMcpHandler(() => createServer({ ...options, remote: true }), {
    onerror: (error) => console.error(`triangle mcp: ${error.message}`)
  });
}
