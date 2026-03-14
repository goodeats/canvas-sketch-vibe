import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSketch,
  deleteSketch,
  duplicateSketch,
  getSketch,
  listSketches,
  renameSketch,
  updateSketch
} from './sketchStore.js';
import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  UpdateSketchInput
} from '../shared/sketch.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');

app.use(express.json());

app.get('/api/sketches', async (_request, response) => {
  const sketches = await listSketches();
  response.json(sketches);
});

app.get('/api/sketches/:id', async (request, response) => {
  const sketch = await getSketch(request.params.id);

  if (!sketch) {
    response.status(404).json({ message: 'Sketch not found.' });
    return;
  }

  response.json(sketch);
});

app.post('/api/sketches', async (request, response) => {
  try {
    const sketch = await createSketch(request.body as CreateSketchInput);
    response.status(201).json(sketch);
  } catch (error) {
    response.status(400).json({
      message: error instanceof Error ? error.message : 'Could not create sketch.'
    });
  }
});

app.put('/api/sketches/:id', async (request, response) => {
  try {
    const sketch = await updateSketch(request.params.id, request.body as UpdateSketchInput);
    response.json(sketch);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not update sketch.';
    response.status(message === 'Sketch not found.' ? 404 : 400).json({ message });
  }
});

app.post('/api/sketches/:id/duplicate', async (request, response) => {
  try {
    const sketch = await duplicateSketch(request.params.id, request.body as DuplicateSketchInput);
    response.status(201).json(sketch);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not duplicate sketch.';
    response.status(message === 'Sketch not found.' ? 404 : 400).json({ message });
  }
});

app.post('/api/sketches/:id/rename', async (request, response) => {
  try {
    const sketch = await renameSketch(request.params.id, request.body as RenameSketchInput);
    response.json(sketch);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not rename sketch.';
    response.status(message === 'Sketch not found.' ? 404 : 400).json({ message });
  }
});

app.delete('/api/sketches/:id', async (request, response) => {
  try {
    await deleteSketch(request.params.id);
    response.status(204).end();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete sketch.';
    response.status(message === 'Sketch not found.' ? 404 : 400).json({ message });
  }
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(distDir));
  app.get(/.*/, (_request, response) => {
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, () => {
  console.log(`Sketch API listening on http://localhost:${port}`);
});
