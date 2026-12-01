import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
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
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return savedDesignHttpResponse(context.savedDesigns.createJson(body));
}
