import type { LoaderFunctionArgs } from 'react-router';
import { generationBinaryResponse } from './generation-http.server';

export function loader({ params, context }: LoaderFunctionArgs) {
  return generationBinaryResponse(
    () => context.imageGenerationService.getLibraryAsset(params.filename ?? ''),
    {
      errorFallbackStatus: 404,
      errorFallbackMessage: 'Could not load prompt library asset.'
    }
  );
}
