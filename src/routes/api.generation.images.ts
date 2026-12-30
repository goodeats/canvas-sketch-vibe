import type { ActionFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { generationJsonResponse, generationMethodNotAllowed } from './generation-http.server';

export function loader() {
  return generationMethodNotAllowed('POST');
}

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return generationMethodNotAllowed('POST');
  }
  const body = await readJsonBody(request);
  return generationJsonResponse(() => context.imageGenerationService.generateImage(body), {
    okStatus: 201,
    errorFallbackMessage: 'Could not generate image.'
  });
}
