import { Router } from 'express';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import { imageGenerationService } from '../services/image-generation-service.js';

export const generationRoutes = Router();

generationRoutes.get('/generation/models', (_request, response) => {
  response.json(imageGenerationService.getCatalog());
});

generationRoutes.get('/generation/credits', async (_request, response) => {
  try {
    response.json(await imageGenerationService.getCredits());
  } catch (error) {
    response.status(getErrorStatus(error, 500)).json({
      message: getErrorMessage(error, 'Could not fetch generation credits.')
    });
  }
});

generationRoutes.get('/generation/library', async (_request, response) => {
  try {
    response.json(await imageGenerationService.listLibrary());
  } catch (error) {
    response.status(getErrorStatus(error, 500)).json({
      message: getErrorMessage(error, 'Could not list prompt library.')
    });
  }
});

generationRoutes.get('/generation/library/assets/:filename', async (request, response) => {
  try {
    const { buffer, mimeType } = await imageGenerationService.getLibraryAsset(request.params.filename);
    response.type(mimeType).send(buffer);
  } catch (error) {
    response.status(getErrorStatus(error, 404)).json({
      message: getErrorMessage(error, 'Could not load prompt library asset.')
    });
  }
});

generationRoutes.patch('/generation/library/:id', async (request, response) => {
  try {
    const item = await imageGenerationService.updateLibraryItem(request.params.id, request.body);
    response.json(item);
  } catch (error) {
    response.status(getErrorStatus(error, 400)).json({
      message: getErrorMessage(error, 'Could not update prompt library item.')
    });
  }
});

generationRoutes.delete('/generation/library/:id', async (request, response) => {
  try {
    await imageGenerationService.deleteLibraryItem(request.params.id);
    response.status(204).end();
  } catch (error) {
    response.status(getErrorStatus(error, 404)).json({
      message: getErrorMessage(error, 'Could not delete prompt library item.')
    });
  }
});

generationRoutes.post('/generation/images', async (request, response) => {
  try {
    const result = await imageGenerationService.generateImage(request.body);
    response.status(201).json(result);
  } catch (error) {
    response.status(getErrorStatus(error, 500)).json({
      message: getErrorMessage(error, 'Could not generate image.')
    });
  }
});
