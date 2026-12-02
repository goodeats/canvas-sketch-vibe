import { z } from 'zod';

const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';
const PNG_BASE64_PAYLOAD = /^[A-Za-z0-9+/]+={0,2}$/;
/** Decoded PNG byte cap (PAT-118 / engine 2.3.0+). */
const MAX_PNG_DECODED_BYTES = 512 * 1024;
/** `ceil(MAX_PNG_DECODED_BYTES / 3) * 4` — reject huge strings before decode. */
const MAX_PNG_BASE64_CHARS = 699_052;

/** Decoded length without allocating: floor(len·3/4) − trailing `=` padding. */
function decodedPngByteLength(base64: string): number {
  const len = base64.length;
  let padding = 0;
  if (len >= 1 && base64.charAt(len - 1) === '=') padding += 1;
  if (len >= 2 && base64.charAt(len - 2) === '=') padding += 1;
  return Math.floor((len * 3) / 4) - padding;
}

// One issue per failure: a wrong prefix otherwise re-fails the base64 check and reports a
// misleading "must be standard base64" for an otherwise valid JPEG/WebP payload (PAT-119).
const pngDataUri = z.string().superRefine((uri, ctx) => {
  if (!uri.startsWith(PNG_DATA_URI_PREFIX)) {
    ctx.addIssue({
      code: 'custom',
      message:
        'expected a PNG data URI (data:image/png;base64,...); only PNG is supported in v1, convert JPEG or WebP to PNG'
    });
    return;
  }
  const payload = uri.slice(PNG_DATA_URI_PREFIX.length);
  if (!PNG_BASE64_PAYLOAD.test(payload)) {
    ctx.addIssue({ code: 'custom', message: 'PNG data URI must be standard base64' });
    return;
  }
  if (payload.length > MAX_PNG_BASE64_CHARS) {
    ctx.addIssue({
      code: 'custom',
      message: `PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${decodedPngByteLength(payload)}`
    });
    return;
  }
  const decoded = decodedPngByteLength(payload);
  if (decoded > MAX_PNG_DECODED_BYTES) {
    ctx.addIssue({
      code: 'custom',
      message: `PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${decoded}`
    });
  }
});

export const imageDesign = z
  .strictObject({
    source: z.strictObject({
      type: z.literal('data-uri'),
      uri: pngDataUri
    }),
    fit: z.enum(['cover', 'contain', 'fill']).default('cover')
  })
  .describe(
    'Embedded PNG for pixel fill/stroke, placement, and tone. uri is data:image/png;base64,…; ≤ 512 KiB decoded (engine 2.3.0+; older pins still cap base64 character length at 524288), ≤ 1024×1024 px, non-interlaced. fit is cover (default), contain, or fill over the full canvas.'
  );
