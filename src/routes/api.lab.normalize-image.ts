import type { ActionFunctionArgs } from 'react-router';
import { normalizePhotoToPng, pngBufferToDataUri } from '../../server/services/normalize-photo-service.js';
import { parsePhotoUpload } from '../../server/services/parse-photo-upload.js';
import { sketchJsonResponse, sketchMethodNotAllowed } from './sketch-http.server';

export function loader() {
  return sketchMethodNotAllowed('POST');
}

/**
 * Desktop HEIC fallback for Lab: accept a multi-MB phone photo, return a recipe
 * PNG data URI (≤512 KiB / ≤1024 edge). iOS Safari usually finishes client-side.
 */
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return sketchMethodNotAllowed('POST');
  }

  return sketchJsonResponse(
    async () => {
      const upload = await parsePhotoUpload(request);
      const result = await normalizePhotoToPng(upload.buffer, {
        fileName: upload.filename,
        mimeType: upload.mimeType,
        maxBytes: upload.maxBytes,
        maxEdge: upload.maxEdge
      });
      return {
        uri: pngBufferToDataUri(result.png),
        width: result.width,
        height: result.height,
        originalBytes: result.originalBytes,
        sizeBytes: result.png.byteLength
      };
    },
    {
      okStatus: 200,
      errorFallbackStatus: 400,
      errorFallbackMessage: 'Could not convert that photo.'
    }
  );
}
