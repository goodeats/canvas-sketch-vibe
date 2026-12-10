import type { LoaderFunctionArgs } from 'react-router';
import { generationJsonResponse } from './generation-http.server';

export function loader({ context }: LoaderFunctionArgs) {
  return generationJsonResponse(() => context.imageGenerationService.listLibrary(), {
    errorFallbackMessage: 'Could not list prompt library.'
  });
}
