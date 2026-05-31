import type { SketchCategory, SketchDocument } from './types.js';

export const SKETCH_EXAMPLES_DIR = 'examples';
export const SKETCH_MY_DIR = 'my';

export interface SketchListItem extends SketchDocument {
  category: SketchCategory;
}

export function isExampleSketch(sketch: Pick<SketchListItem, 'category'>): boolean {
  return sketch.category === 'example';
}

export function getSketchStorageLabel(category: SketchCategory): string {
  return category === 'example' ? SKETCH_EXAMPLES_DIR : SKETCH_MY_DIR;
}
