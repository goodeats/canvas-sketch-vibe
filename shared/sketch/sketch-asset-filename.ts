export function mimeTypeToImageExtension(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    default:
      return 'png';
  }
}

export function sanitizeSketchAssetBasename(filename: string): string {
  let base = filename.split(/[/\\]/).pop()?.trim() ?? '';

  if (!base || base === '.' || base === '..' || base.toLowerCase() === 'blob') {
    return 'image';
  }

  base = base
    .replace(/[^\w.\-() ]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
  return base.slice(0, 120) || 'image';
}

/** Build a safe on-disk filename, preserving the original stem when possible. */
export function buildSketchAssetFilename(originalFileName: string, mimeType: string): string {
  const base = sanitizeSketchAssetBasename(originalFileName);
  const extension = mimeTypeToImageExtension(mimeType);
  const stem = base.replace(/\.[^.]+$/, '') || 'image';
  return `${stem}.${extension}`;
}

export function dedupeSketchAssetFilename(filename: string, taken: ReadonlySet<string>): string {
  if (!taken.has(filename)) {
    return filename;
  }

  const dot = filename.lastIndexOf('.');
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : '';

  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${stem}-${index}${extension}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${stem}-${Date.now()}${extension}`;
}

export function formatSketchImageBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
