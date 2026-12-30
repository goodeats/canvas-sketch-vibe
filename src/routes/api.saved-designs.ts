import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { savedDesignHttpResponse } from './saved-design-http.server';

export function loader({ request, context }: LoaderFunctionArgs) {
  return savedDesignHttpResponse(context.savedDesigns.listJson(new URL(request.url)));
}

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return savedDesignHttpResponse({
      kind: 'json',
      status: 405,
      body: { message: 'Method not allowed' },
      allow: 'GET, POST'
    });
  }
  const body = await readJsonBody(request);
  return savedDesignHttpResponse(context.savedDesigns.createJson(body));
}
