import { Router } from 'express';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import { imageGenerationService } from '../services/imageGenerationService.js';

export const generationRoutes = Router();

generationRoutes.get('/generation/models', (_request, response) => {
  response.json(imageGenerationService.getCatalog());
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
