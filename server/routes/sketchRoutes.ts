import { Router } from 'express';
import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  UpdateSketchInput
} from '../../shared/sketch.js';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import { sketchService } from '../services/sketchService.js';

export const sketchRoutes = Router();

sketchRoutes.get('/sketches', async (_request, response) => {
  const sketches = await sketchService.listSketches();
  response.json(sketches);
});

sketchRoutes.get('/sketches/:id', async (request, response) => {
  const sketch = await sketchService.getSketch(request.params.id);

  if (!sketch) {
    response.status(404).json({ message: 'Sketch not found.' });
    return;
  }

  response.json(sketch);
});

sketchRoutes.post('/sketches', async (request, response) => {
  try {
    const sketch = await sketchService.createSketch(request.body as CreateSketchInput);
    response.status(201).json(sketch);
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not create sketch.')
    });
  }
});

sketchRoutes.put('/sketches/:id', async (request, response) => {
  try {
    const sketch = await sketchService.updateSketch(request.params.id, request.body as UpdateSketchInput);
    response.json(sketch);
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not update sketch.')
    });
  }
});

sketchRoutes.post('/sketches/:id/duplicate', async (request, response) => {
  try {
    const sketch = await sketchService.duplicateSketch(request.params.id, request.body as DuplicateSketchInput);
    response.status(201).json(sketch);
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not duplicate sketch.')
    });
  }
});

sketchRoutes.post('/sketches/:id/rename', async (request, response) => {
  try {
    const sketch = await sketchService.renameSketch(request.params.id, request.body as RenameSketchInput);
    response.json(sketch);
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not rename sketch.')
    });
  }
});

sketchRoutes.delete('/sketches/:id', async (request, response) => {
  try {
    await sketchService.deleteSketch(request.params.id);
    response.status(204).end();
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not delete sketch.')
    });
  }
});
