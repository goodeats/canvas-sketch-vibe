import { mergeExportSettings, type SketchDocument } from '@shared/sketch';
import { renderSketchToCanvas } from '../export/canvas2d-export';
import {
  resolveSketchThumbnailSize,
  SKETCH_THUMBNAIL_MAX_EDGE_PX,
  sketchThumbnailKey
} from './sketch-thumbnail-key';
import { createThumbnailQueue } from './thumbnail-queue';

const thumbnailQueue = createThumbnailQueue({ concurrency: 2, maxEntries: 48 });

/** Render a small 2D-canvas PNG data URL of the sketch, fitting its full frame. */
export async function renderSketchThumbnail(sketch: SketchDocument): Promise<string> {
  const size = resolveSketchThumbnailSize(
    sketch.params.canvasWidth,
    sketch.params.canvasHeight,
    SKETCH_THUMBNAIL_MAX_EDGE_PX
  );
  const settings = mergeExportSettings(sketch.export);
  const canvas = await renderSketchToCanvas({
    ...sketch,
    export: {
      ...settings,
      dimensionMode: 'custom',
      units: 'px',
      customWidth: size.width,
      customHeight: size.height,
      bleed: 0,
      pixelsPerInch: 72,
      orientation: size.width >= size.height ? 'landscape' : 'portrait',
      encoding: 'image/png',
      encodingQuality: 1
    }
  });

  return canvas.toDataURL('image/png');
}

export function peekSketchThumbnail(key: string): string | null {
  return thumbnailQueue.peek(key) ?? null;
}

export function requestSketchThumbnail(sketch: SketchDocument): Promise<string> {
  const key = sketchThumbnailKey(sketch);
  return thumbnailQueue.request(key, () => renderSketchThumbnail(sketch));
}
