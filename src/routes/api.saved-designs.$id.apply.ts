import type { ActionFunctionArgs } from 'react-router';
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
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return savedDesignHttpResponse(context.savedDesigns.applyJson(params.id ?? '', body));
}
