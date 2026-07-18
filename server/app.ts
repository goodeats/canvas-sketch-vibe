import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sketchRoutes } from './routes/sketch-routes.js';
import { generationRoutes } from './routes/generation-routes.js';

export function createApp() {
  const app = express();

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const projectRoot = path.resolve(__dirname, '..');
  const distDir = path.join(projectRoot, 'dist');

  app.use(express.json());
  app.use('/api', sketchRoutes);
  app.use('/api', generationRoutes);
  app.use('/sketches/assets', express.static(path.join(projectRoot, 'sketches', 'assets')));

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(distDir));
    app.get(/.*/, (_request, response) => {
      response.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
