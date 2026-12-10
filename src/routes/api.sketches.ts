import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { readJsonBody, sketchJsonResponse, sketchMethodNotAllowed } from './sketch-http.server';

export function loader({ context }: LoaderFunctionArgs) {
  return sketchJsonResponse(() => context.sketchService.listSketches(), {
    errorFallbackMessage: 'Could not list sketches.'
  });
}

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return sketchMethodNotAllowed('GET, POST');
  }
  const body = await readJsonBody(request);
  return sketchJsonResponse(() => context.sketchService.createSketch(body), {
    okStatus: 201,
    errorFallbackStatus: 400,
    errorFallbackMessage: 'Could not create sketch.'
  });
}
