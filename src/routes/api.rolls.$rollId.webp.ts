import { readRollExportOptions } from '@shared/rolls/export-query';
import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export async function loader({ request, params, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const options = readRollExportOptions(url.searchParams, 'webp');
  if (options.disposition !== 'attachment' && url.searchParams.get('download') === null) {
    options.disposition = 'attachment';
  }
  return rollHttpResponse(await context.rollFeed.exportRoll(params.rollId ?? '', options));
}
