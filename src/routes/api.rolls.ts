import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { readJsonBody } from '../../server/json-body.js';
import { rollHttpResponse } from './roll-http.server';

export function loader({ request, context }: LoaderFunctionArgs) {
  return rollHttpResponse(context.rollFeed.listJson(new URL(request.url)));
}

export async function action({ request, context }: ActionFunctionArgs) {
  const body = await readJsonBody(request);
  return rollHttpResponse(context.rollFeed.createJson(body));
}
