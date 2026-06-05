const imageCache = new Map<string, Promise<HTMLImageElement>>();

/** Load a sketch asset URL with in-memory deduplication (browser only). */
export function loadSketchImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) {
    return cached;
  }

  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load image: ${src}`));
    image.src = src;
  });

  imageCache.set(src, pending);
  pending.catch(() => {
    imageCache.delete(src);
  });

  return pending;
}

export function clearSketchImageCache(): void {
  imageCache.clear();
}
