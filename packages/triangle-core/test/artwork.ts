import type { Scene } from '../src/scene.js';

/** Compare generate output across engine pins: ignore engineVersion and optional item ids. */
export function artwork(scene: Scene) {
  const { engineVersion: _engineVersion, ...rest } = scene;
  return {
    ...rest,
    items: rest.items.map(({ id: _id, ...item }) => item)
  };
}
