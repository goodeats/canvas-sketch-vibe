import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { savedDesignHttpResponse } from './saved-design-http.server';

export function loader({ params, context }: LoaderFunctionArgs) {
  return savedDesignHttpResponse(context.savedDesigns.getJson(params.id ?? ''));
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const id = params.id ?? '';
  if (request.method === 'DELETE') {
    return savedDesignHttpResponse(context.savedDesigns.deleteJson(id));
  }
  if (request.method === 'PATCH') {
    const body = await readJsonBody(request);
    return savedDesignHttpResponse(context.savedDesigns.patchJson(id, body));
  }
  return savedDesignHttpResponse({
    kind: 'json',
    status: 405,
    body: { message: 'Method not allowed' },
    allow: 'GET, PATCH, DELETE'
  });
}
