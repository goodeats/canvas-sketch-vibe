import type { ActionFunctionArgs } from 'react-router';
import { generationJsonResponse, generationMethodNotAllowed } from './generation-http.server';

export function loader() {
  return generationMethodNotAllowed('POST');
}

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return generationMethodNotAllowed('POST');
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return generationJsonResponse(() => context.imageGenerationService.generateImage(body), {
    okStatus: 201,
    errorFallbackMessage: 'Could not generate image.'
  });
}
