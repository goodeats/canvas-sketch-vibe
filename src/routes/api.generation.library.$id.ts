import type { ActionFunctionArgs } from 'react-router';
import {
  generationEmptyResponse,
  generationJsonResponse,
  generationMethodNotAllowed
} from './generation-http.server';

export async function action({ request, params, context }: ActionFunctionArgs) {
  const id = params.id ?? '';
  if (request.method === 'DELETE') {
    return generationEmptyResponse(() => context.imageGenerationService.deleteLibraryItem(id), {
      errorFallbackStatus: 404,
      errorFallbackMessage: 'Could not delete prompt library item.'
    });
  }
  if (request.method === 'PATCH') {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    return generationJsonResponse(() => context.imageGenerationService.updateLibraryItem(id, body), {
      errorFallbackStatus: 400,
      errorFallbackMessage: 'Could not update prompt library item.'
    });
  }
  return generationMethodNotAllowed('PATCH, DELETE');
}
