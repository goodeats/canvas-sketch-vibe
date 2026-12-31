import { buildSketchDraft, type SketchListItem } from '@shared/sketch';
import { expect, it } from 'vitest';
import { resolveSketchThumbnailSize, sketchThumbnailKey } from './sketch-thumbnail-key';

function sketch(overrides: Partial<SketchListItem> = {}): SketchListItem {
  const draft = buildSketchDraft('triangleField', { sketchCount: 1 });
  return {
    ...draft,
    id: 'board-key-sketch',
    category: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

it('keys on rendered sketch content, ignoring metadata and object property order', () => {
  const base = sketch();
  const reorderedParams = Object.fromEntries(Object.entries(base.params).reverse()) as typeof base.params;
  const reordered: SketchListItem = {
    ...base,
    name: 'Renamed sketch',
    description: 'Updated description',
    updatedAt: '2026-02-02T00:00:00.000Z',
    params: reorderedParams
  };

  expect(sketchThumbnailKey(reordered)).toBe(sketchThumbnailKey(base));
  expect(sketchThumbnailKey({ ...base, params: { ...base.params, backgroundTop: '#ff0000' } })).not.toBe(
    sketchThumbnailKey(base)
  );
  expect(sketchThumbnailKey({ ...base, script: 'return {};' })).not.toBe(sketchThumbnailKey(base));
});

it('fits the thumbnail inside the max edge without upscaling or changing aspect ratio', () => {
  expect(resolveSketchThumbnailSize(1080, 1920)).toEqual({ width: 180, height: 320 });
  expect(resolveSketchThumbnailSize(1920, 1080)).toEqual({ width: 320, height: 180 });
  expect(resolveSketchThumbnailSize(400, 300)).toEqual({ width: 320, height: 240 });
  expect(resolveSketchThumbnailSize(120, 80)).toEqual({ width: 120, height: 80 });
  expect(resolveSketchThumbnailSize(0, 0)).toEqual({ width: 1, height: 1 });
});
