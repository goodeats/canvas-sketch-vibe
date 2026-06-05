/** Relative to `sketches/assets/` on disk; served at `/sketches/assets/`. */
export function sketchAssetUrl(relativePath: string): string {
  const normalized = relativePath.replace(/^\/+/, '');
  return `/sketches/assets/${normalized}`;
}
