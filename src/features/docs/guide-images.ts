/**
 * Guide articles keep their screenshots next to the recipe that made them. Vite
 * emits each PNG at build time, so the app can show the same image the repo
 * guide and its golden test check.
 */

const guideImageUrls = import.meta.glob('../../../docs/guides/*/images/*.png', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>;

export function guideImages(guide: string): Record<string, string> {
  const prefix = `../../../docs/guides/${guide}/`;
  const images: Record<string, string> = {};
  for (const [path, url] of Object.entries(guideImageUrls)) {
    if (path.startsWith(prefix)) images[path.slice(prefix.length)] = url;
  }
  return images;
}
