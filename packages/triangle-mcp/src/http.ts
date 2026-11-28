import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import { type CreateServerOptions, createServer } from './create-server.js';

/**
 * Stateless Streamable HTTP handler: a fresh `createServer()` instance serves every request.
 *
 * Each instance builds its `resource_link` URLs from `APP_ORIGIN` when set, otherwise from the
 * request's own origin (Express hands over a `Request` built with `trust proxy`, so Fly's TLS
 * edge yields `https://<public host>`). That keeps `roll` links pointing at the same
 * `/api/rolls/:id.png` path the app and `/lab` use.
 *
 * `maxRequestBodySize` is intentionally not set: the MCP SDK's 4 MiB default
 * (see `MCP_HTTP_MAX_REQUEST_BODY_BYTES`) rejects larger bodies with 413 before `sequence`
 * runs. Inline base64 frames share that budget with the JSON, so clients send https URL frames
 * for larger sets. Do not raise the cap without a documented payload plan.
 */
export function createHttpHandler(options: CreateServerOptions = {}): McpHttpHandler {
  return createMcpHandler(
    (ctx) =>
      createServer({
        ...options,
        remote: true,
        // `APP_ORIGIN` is the deploy's canonical public origin; otherwise use the request.
        publicBaseUrl:
          process.env.APP_ORIGIN ??
          options.publicBaseUrl ??
          (ctx.requestInfo ? new URL(ctx.requestInfo.url).origin : undefined)
      }),
    {
      onerror: (error) => console.error(`triangle mcp: ${error.message}`)
    }
  );
}
