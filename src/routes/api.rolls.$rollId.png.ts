import { defaultInlinePngOptions } from '@shared/rolls/export-query';
import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export async function loader({ request, params, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return rollHttpResponse(
    await context.rollFeed.exportRoll(params.rollId ?? '', defaultInlinePngOptions(url.searchParams))
  );
}
