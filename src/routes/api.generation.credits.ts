import type { LoaderFunctionArgs } from 'react-router';
import { generationJsonResponse } from './generation-http.server';

export function loader({ context }: LoaderFunctionArgs) {
  return generationJsonResponse(() => context.imageGenerationService.getCredits(), {
    errorFallbackMessage: 'Could not fetch generation credits.'
  });
}
