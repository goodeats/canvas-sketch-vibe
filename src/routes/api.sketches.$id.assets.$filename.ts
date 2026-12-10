import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  sketchBinaryResponse,
  sketchEmptyResponse,
  sketchMethodNotAllowed
} from './sketch-http.server';

export function loader({ params, context }: LoaderFunctionArgs) {
  return sketchBinaryResponse(
    () => context.sketchAssetService.getAsset(params.id ?? '', params.filename ?? ''),
    {
      errorFallbackStatus: 404,
      errorFallbackMessage: 'Could not load sketch asset.'
    }
  );
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  if (request.method !== 'DELETE') {
    return sketchMethodNotAllowed('GET, DELETE');
  }
  return sketchEmptyResponse(
    () => context.sketchAssetService.deleteAsset(params.id ?? '', params.filename ?? ''),
    {
      errorFallbackStatus: 404,
      errorFallbackMessage: 'Could not delete sketch asset.'
    }
  );
}
