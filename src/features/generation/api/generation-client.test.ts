import { afterEach, expect, it, vi } from 'vitest';
import {
  buildGeneratedImageFilename,
  generatedImageToBlobUrl,
  importPromptLibraryItemToSketch
} from './generation-client';

afterEach(() => vi.unstubAllGlobals());
it.each([
  ['  LAKE & Sky!', 'image/jpeg', 'generated-lake-sky.jpg'],
  ['!!!', 'image/webp', 'generated-image.webp'],
  ['a'.repeat(60), 'image/png', `generated-${'a'.repeat(48)}.png`]
])('names downloads from %s', (prompt, mime, expected) => {
  expect(
    buildGeneratedImageFilename(
      { prompt, providerId: 'huggingface', modelId: 'demo', generatedAt: '2026-01-01' },
      mime
    )
  ).toBe(expected);
});
it('decodes binary image bytes and preserves the media type', async () => {
  const url = generatedImageToBlobUrl({ data: 'AP8=', mimeType: 'image/png', width: 1, height: 1 });
  try {
    const response = await fetch(url);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0, 255]));
  } finally {
    URL.revokeObjectURL(url);
  }
});
it('imports a library asset with each id encoded separately', async () => {
  const fetch = vi.fn(async () => Response.json({}));
  vi.stubGlobal('fetch', fetch);
  await importPromptLibraryItemToSketch('my sketch', 'a/b');
  expect(fetch).toHaveBeenCalledWith('/api/sketches/my%20sketch/assets/from-library/a%2Fb', {
    method: 'POST'
  });
});
