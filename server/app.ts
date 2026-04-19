import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sketchRoutes } from './routes/sketchRoutes.js';

export function createApp() {
  const app = express();

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const projectRoot = path.resolve(__dirname, '..');
  const distDir = path.join(projectRoot, 'dist');

  app.use(express.json());
  app.use('/api', sketchRoutes);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(distDir));
    app.get(/.*/, (_request, response) => {
      response.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
