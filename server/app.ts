import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { mountMcp } from './mcp-route.js';
import { pinGate } from './middleware/pin-gate.js';
import { generationRoutes } from './routes/generation-routes.js';
import { sketchRoutes } from './routes/sketch-routes.js';

export type App = express.Express & { closeMcp: () => Promise<void> };

export function createApp(): App {
  const app = express();

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const projectRoot = path.resolve(__dirname, '..');
  const distDir = path.join(projectRoot, 'dist');
  const isProduction = process.env.NODE_ENV === 'production';

  // Before auth so Fly health checks and deploy smoke tests need no credentials.
  app.get('/healthz', (_request, response) => {
    response.json({ ok: true, commit: process.env.COMMIT_SHA ?? 'dev' });
  });

  // Remote MCP is Bearer-auth'd, not the browser PIN. Mount before pinGate so /mcp never redirects.
  const mcp = mountMcp(app);

  const pin = process.env.ACCESS_PIN;
  if (pin) {
    if (!/^\d{4,8}$/.test(pin)) throw new Error('ACCESS_PIN must be 4 to 8 digits');
    const sessionSecret =
      process.env.SESSION_SECRET ?? (isProduction ? undefined : randomBytes(32).toString('hex'));
    if (!sessionSecret) {
      throw new Error(
        'SESSION_SECRET must be set when NODE_ENV=production (fly secrets set SESSION_SECRET=$(openssl rand -hex 32))'
      );
    }
    // Fly's proxy terminates TLS; trusting one hop makes req.secure and req.ip reflect the real client.
    if (isProduction) app.set('trust proxy', 1);
    app.use(pinGate({ pin, sessionSecret, secureCookies: isProduction, appName: 'Canvas Sketch Vibe' }));
  } else if (isProduction) {
    // The editor writes files and spends Hugging Face credits; never serve it publicly by accident.
    throw new Error(
      'ACCESS_PIN must be set when NODE_ENV=production (fly secrets set ACCESS_PIN=<4 digits>)'
    );
  }

  app.use(express.json());
  app.use('/api', sketchRoutes);
  app.use('/api', generationRoutes);
  app.use('/sketches/assets', express.static(path.join(projectRoot, 'sketches', 'assets')));

  if (isProduction) {
    app.use(express.static(distDir));
    app.get(/.*/, (_request, response) => {
      response.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return Object.assign(app, { closeMcp: () => mcp.close() });
}
