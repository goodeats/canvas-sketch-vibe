import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  readJsonBody,
  sketchEmptyResponse,
  sketchJsonResponse,
  sketchMethodNotAllowed
} from './sketch-http.server';

export async function loader({ params, context }: LoaderFunctionArgs) {
  const id = params.id ?? '';
  const sketch = await context.sketchService.getSketch(id);
  if (!sketch) {
    return Response.json({ message: 'Sketch not found.' }, { status: 404 });
  }
  return Response.json(sketch);
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const id = params.id ?? '';
  if (request.method === 'PUT') {
    const body = await readJsonBody(request);
    return sketchJsonResponse(() => context.sketchService.updateSketch(id, body), {
      errorFallbackStatus: 400,
      errorFallbackMessage: 'Could not update sketch.'
    });
  }
  if (request.method === 'DELETE') {
    return sketchEmptyResponse(() => context.sketchService.deleteSketch(id), {
      errorFallbackStatus: 400,
      errorFallbackMessage: 'Could not delete sketch.'
    });
  }
  return sketchMethodNotAllowed('GET, PUT, DELETE');
}
