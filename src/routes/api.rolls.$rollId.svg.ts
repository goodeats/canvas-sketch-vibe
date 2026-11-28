import { readPrintExportQuery } from '@shared/rolls/print';
import type { LoaderFunctionArgs } from 'react-router';
import { rollHttpResponse } from './roll-http.server';

export function loader({ request, params, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return rollHttpResponse(
    context.rollFeed.svg(
      params.rollId ?? '',
      url.searchParams.get('width'),
      readPrintExportQuery(url.searchParams)
    )
  );
}
