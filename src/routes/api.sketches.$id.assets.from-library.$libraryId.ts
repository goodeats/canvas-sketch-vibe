import type { ActionFunctionArgs } from 'react-router';
import { sketchJsonResponse, sketchMethodNotAllowed } from './sketch-http.server';

export function loader() {
  return sketchMethodNotAllowed('POST');
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return sketchMethodNotAllowed('POST');
  }
  return sketchJsonResponse(
    () =>
      context.imageGenerationService.importLibraryItemToSketch(
        params.libraryId ?? '',
        params.id ?? ''
      ),
    {
      okStatus: 201,
      errorFallbackStatus: 400,
      errorFallbackMessage: 'Could not import starred prompt image.'
    }
  );
}
