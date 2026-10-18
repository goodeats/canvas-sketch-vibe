import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './create-server.js';

// stdout is the JSON-RPC channel; anything human-readable goes to stderr.
// Serves 2026-07-28 (modern) clients and 2025-era (initialize handshake) clients from the same factory.
const handle = serveStdio(() => createServer(), {
  onerror: (error) => console.error(`triangle mcp: ${error.message}`)
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void handle.close());
}
console.error('triangle mcp: serving on stdio');
