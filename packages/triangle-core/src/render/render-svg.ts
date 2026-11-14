import { renderReleasedSvg } from '../engines.js';
import type { Scene } from '../scene.js';

/**
 * SVG for a scene using the renderer frozen with `scene.engineVersion`.
 * PNG rasterization (`renderPng`) is not frozen — see that file.
 */
export function renderSvg(scene: Scene): string {
  return renderReleasedSvg(scene);
}
