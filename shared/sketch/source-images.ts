import { formatSketchImageBytes } from './sketch-asset-filename.js';
import type { LayerSourceImage, SketchLayer, SketchSourceImage } from './types.js';

export function layerSourceImageDisplayName(
  entry: Pick<LayerSourceImage, 'originalFileName' | 'path'>
): string {
  const original = entry.originalFileName?.trim();
  if (original) {
    return original;
  }

  const segment = entry.path.split('/').pop();
  return segment && segment.length > 0 ? segment : entry.path;
}

export { formatSketchImageBytes };

export function createLayerSourceImageId(): string {
  return `source-image-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createLayerSourceImageFromUpload(
  upload: SketchSourceImage,
  id = createLayerSourceImageId()
): LayerSourceImage {
  return {
    id,
    path: upload.path,
    width: upload.width,
    height: upload.height,
    mimeType: upload.mimeType,
    originalFileName: upload.originalFileName,
    originalBytes: upload.originalBytes,
    sizeBytes: upload.sizeBytes,
    compressed: upload.compressed,
    uploadedAt: upload.uploadedAt,
    visible: true,
    opacity: 1
  };
}

export function legacySourceImageToEntry(image: SketchSourceImage): LayerSourceImage {
  return createLayerSourceImageFromUpload(image, createLayerSourceImageId());
}

export function normalizeLayerSourceImageEntry(value: unknown, index: number): LayerSourceImage | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const record = value as Partial<LayerSourceImage>;
  const path = typeof record.path === 'string' ? record.path.trim() : '';
  if (!path) {
    return null;
  }

  const width = typeof record.width === 'number' && Number.isFinite(record.width) ? record.width : 1;
  const height = typeof record.height === 'number' && Number.isFinite(record.height) ? record.height : 1;
  const opacity =
    typeof record.opacity === 'number' && Number.isFinite(record.opacity)
      ? Math.min(1, Math.max(0, record.opacity))
      : 1;

  return {
    id: typeof record.id === 'string' && record.id.length > 0 ? record.id : `source-image-legacy-${index}`,
    path,
    width,
    height,
    mimeType: typeof record.mimeType === 'string' ? record.mimeType : undefined,
    originalFileName: typeof record.originalFileName === 'string' ? record.originalFileName : undefined,
    originalBytes:
      typeof record.originalBytes === 'number' && Number.isFinite(record.originalBytes)
        ? record.originalBytes
        : undefined,
    sizeBytes:
      typeof record.sizeBytes === 'number' && Number.isFinite(record.sizeBytes)
        ? record.sizeBytes
        : undefined,
    compressed: typeof record.compressed === 'boolean' ? record.compressed : undefined,
    uploadedAt: typeof record.uploadedAt === 'string' ? record.uploadedAt : undefined,
    visible: record.visible !== false,
    opacity
  };
}

/** Resolve ordered source images from layer fields (migrates legacy `sourceImage`). */
export function resolveLayerSourceImages(
  layer: Pick<SketchLayer, 'sourceImage' | 'sourceImages'>
): LayerSourceImage[] {
  if (layer.sourceImages && layer.sourceImages.length > 0) {
    return layer.sourceImages
      .map((entry, index) => normalizeLayerSourceImageEntry(entry, index))
      .filter(Boolean) as LayerSourceImage[];
  }

  if (layer.sourceImage?.path) {
    return [legacySourceImageToEntry(layer.sourceImage)];
  }

  return [];
}

export function visibleLayerSourceImages(images: LayerSourceImage[]): LayerSourceImage[] {
  return images.filter((entry) => entry.visible && entry.path);
}

export function layerHasSourceImages(layer: Pick<SketchLayer, 'sourceImage' | 'sourceImages'>): boolean {
  return resolveLayerSourceImages(layer).some((entry) => entry.path);
}

export function layerHasVisibleSourceImages(
  layer: Pick<SketchLayer, 'sourceImage' | 'sourceImages'>
): boolean {
  return visibleLayerSourceImages(resolveLayerSourceImages(layer)).length > 0;
}

/** Persist layer with normalized `sourceImages` and no legacy `sourceImage`. */
export function normalizeLayerSourceImagesOnLayer(layer: SketchLayer): SketchLayer {
  const sourceImages = resolveLayerSourceImages(layer);
  const { sourceImage: _legacy, ...rest } = layer;
  const next: SketchLayer = {
    ...rest,
    sourceImages: sourceImages.length > 0 ? sourceImages : undefined
  };

  // Tone needs a sampled image; drop it when the last image is gone.
  if (!next.sourceImages) {
    delete next.tone;
  }

  return next;
}

export function updateLayerSourceImage(
  images: LayerSourceImage[],
  id: string,
  patch: Partial<
    Pick<
      LayerSourceImage,
      | 'visible'
      | 'opacity'
      | 'path'
      | 'width'
      | 'height'
      | 'mimeType'
      | 'originalFileName'
      | 'originalBytes'
      | 'sizeBytes'
      | 'compressed'
      | 'uploadedAt'
    >
  >
): LayerSourceImage[] {
  return images.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
}

export function addLayerSourceImage(
  images: LayerSourceImage[],
  upload: SketchSourceImage
): LayerSourceImage[] {
  return [...images, createLayerSourceImageFromUpload(upload)];
}

export function removeLayerSourceImage(images: LayerSourceImage[], id: string): LayerSourceImage[] {
  return images.filter((entry) => entry.id !== id);
}

export function reorderLayerSourceImage(
  images: LayerSourceImage[],
  index: number,
  direction: -1 | 1
): LayerSourceImage[] {
  const target = index + direction;
  if (index < 0 || index >= images.length || target < 0 || target >= images.length) {
    return images;
  }

  const next = [...images];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
