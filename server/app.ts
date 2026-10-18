import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { basicAuthGate } from './middleware/basic-auth-gate.js';
import { generationRoutes } from './routes/generation-routes.js';
import { sketchRoutes } from './routes/sketch-routes.js';

export function createApp() {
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

  const password = process.env.BASIC_AUTH_PASSWORD;
  if (password) {
    app.use(
      basicAuthGate({
        user: process.env.BASIC_AUTH_USER ?? 'owner',
        password,
        realm: process.env.FLY_APP_NAME ?? 'canvas-sketch-vibe'
      })
    );
  } else if (isProduction) {
    // The editor writes files and spends Hugging Face credits; never serve it publicly by accident.
    throw new Error(
      'BASIC_AUTH_PASSWORD must be set when NODE_ENV=production (fly secrets set BASIC_AUTH_PASSWORD=...)'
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

  return app;
}
