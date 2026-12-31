import { ENGINE_VERSION, generate } from '@canvas-sketch-vibe/triangle-core';
import { expect, it } from 'vitest';
import { blankRecipe, parseLabDraft, setLayoutStyle } from './lab-draft';
import { updateGridFrame } from './lab-editor';

it('keeps rotated grid corners and mitered outlines inside the canvas across aspect changes', () => {
  const recipe = blankRecipe();
  const layer = recipe.layers[0];
  const original = structuredClone(layer);
  setLayoutStyle(layer, 'grid');
  updateGridFrame(original, layer, recipe.canvas);
  for (const [width, height, rows, columns, line] of [
    [375, 375, 4, 4, 1],
    [375, 667, 3, 7, 8],
    [1440, 810, 6, 5, 12]
  ]) {
    const canvas = { ...recipe.canvas, width, height };
    updateGridFrame(structuredClone(layer), layer, recipe.canvas, canvas);
    recipe.canvas = canvas;
    layer.designs.layout = { style: 'grid', rows, columns };
    layer.designs.rotate = { basis: 'random' };
    layer.designs.stroke = { basis: 'defined', color: '#ff0000' };
    layer.designs.line = { width: line };
    const scene = generate(parseLabDraft(recipe), 'edges', ENGINE_VERSION);
    expect(scene.items).toHaveLength(rows * columns);
    for (const item of scene.items) {
      expect(Math.min(item.x, width - item.x, item.y, height - item.y)).toBeGreaterThanOrEqual(
        item.size / Math.sqrt(3) + item.lineWidth
      );
    }
  }
});

it('leaves custom placement and deliberate grid enlargement alone', () => {
  const {
    canvas,
    layers: [layer]
  } = blankRecipe();
  const original = structuredClone(layer);
  const custom = { format: 'pixel' as const, x: -20, y: 0, width: 400, height: 400 };
  layer.frame = { ...custom };
  setLayoutStyle(layer, 'grid');
  updateGridFrame(original, layer, canvas);
  expect(layer.frame).toEqual(custom);

  delete layer.frame;
  updateGridFrame(original, layer, canvas);
  const before = structuredClone(layer);
  layer.designs.size.max = 150;
  updateGridFrame(before, layer, canvas);
  expect(layer.frame).toEqual(before.frame);
  expect(layer.designs.size.max).toBe(150);
});
