import type { ActionFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { savedDesignHttpResponse } from './saved-design-http.server';

export async function action({ request, params, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return savedDesignHttpResponse({
      kind: 'json',
      status: 405,
      body: { message: 'Method not allowed' },
      allow: 'POST'
    });
  }
  const body = await readJsonBody(request);
  return savedDesignHttpResponse(context.savedDesigns.applyJson(params.id ?? '', body));
}
