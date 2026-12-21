import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { describe, expect, it } from 'vitest';
import { openAppStore, withLayerPalette } from './index.js';

const greenField = join(
  import.meta.dirname,
  '..',
  '..',
  'packages',
  'triangle-core',
  'fixtures',
  'recipes',
  'v1',
  'green-field.json'
);

function seedRecipe() {
  const store = openAppStore(':memory:');
  const recipe = JSON.parse(readFileSync(greenField, 'utf8'));
  const { revision } = store.saveRecipe(recipe);
  return { store, recipe, revision };
}

function layerPalette(json: unknown, layerIndex = 0): string[] {
  const layers = (json as { layers?: { designs?: { palette?: string[] } }[] }).layers;
  const colors = layers?.[layerIndex]?.designs?.palette;
  if (!colors) throw new Error(`missing palette at layer ${layerIndex}`);
  return colors;
}

describe('saved design store (named palettes)', () => {
  it('creates, lists, renames, overwrites, and deletes a palette', () => {
    const { store } = seedRecipe();
    try {
      const created = store.savedDesigns.savePalette({
        name: 'Sunset',
        colors: ['#e85d4c', '#f4a261']
      });
      expect(created.created).toBe(true);
      expect(created.palette).toMatchObject({
        kind: 'palette',
        name: 'Sunset',
        colors: ['#e85d4c', '#f4a261'],
        linkCount: 0
      });
      expect(store.savedDesigns.listPalettes()).toEqual([
        expect.objectContaining({ id: created.palette.id, name: 'Sunset' })
      ]);
      expect(store.savedDesigns.getPalette('Sunset').id).toBe(created.palette.id);
      expect(store.savedDesigns.getPalette(created.palette.id).name).toBe('Sunset');

      const renamed = store.savedDesigns.renamePalette('Sunset', 'Dusk');
      expect(renamed.name).toBe('Dusk');
      expect(() => store.savedDesigns.getPalette('Sunset')).toThrow(/no palette/);

      const overwritten = store.savedDesigns.savePalette({
        name: 'Dusk',
        colors: ['#1b2a4a', '#2a9d8f']
      });
      expect(overwritten.created).toBe(false);
      expect(overwritten.palette.colors).toEqual(['#1b2a4a', '#2a9d8f']);

      store.savedDesigns.deletePalette('Dusk');
      expect(store.savedDesigns.listPalettes()).toEqual([]);
    } finally {
      store.close();
    }
  });

  it('rejects bad names and colors', () => {
    const { store } = seedRecipe();
    try {
      expect(() => store.savedDesigns.savePalette({ name: '  ', colors: ['#ffffff'] })).toThrow(
        /palette name/
      );
      expect(() => store.savedDesigns.savePalette({ name: 'x', colors: [] })).toThrow(/at least one/);
      expect(() => store.savedDesigns.savePalette({ name: 'x', colors: ['red'] })).toThrow(/#rrggbb/);
      expect(() => store.savedDesigns.renamePalette('missing', 'y')).toThrow(/no palette/);
    } finally {
      store.close();
    }
  });

  it('applies an unlinked copy by default and clears a prior live link', () => {
    const { store, revision } = seedRecipe();
    try {
      store.savedDesigns.savePalette({ name: 'Ink', colors: ['#111111', '#eeeeee'] });
      const linked = store.savedDesigns.applyPalette({
        palette: 'Ink',
        recipe: revision.name,
        layerIndex: 0,
        mode: 'link'
      });
      expect(linked.mode).toBe('link');
      expect(linked.created).toBe(true);
      expect(store.savedDesigns.getPalette('Ink').linkCount).toBe(1);

      const copied = store.savedDesigns.applyPalette({
        palette: 'Ink',
        recipe: revision.name,
        layerIndex: 0,
        mode: 'copy'
      });
      expect(copied.mode).toBe('copy');
      expect(store.savedDesigns.getPalette('Ink').linkCount).toBe(0);
      expect(layerPalette(store.getRevision(revision.name).json)).toEqual(['#111111', '#eeeeee']);
    } finally {
      store.close();
    }
  });

  it('propagates live-linked palette edits into new revisions without rewriting old rolls', () => {
    const { store, revision } = seedRecipe();
    try {
      store.savedDesigns.savePalette({ name: 'Live', colors: ['#aa0000'] });
      store.savedDesigns.applyPalette({
        palette: 'Live',
        recipe: revision.name,
        layerIndex: 0,
        mode: 'link'
      });
      const afterLink = store.getRevision(revision.name);
      const roll = store.addRoll({
        revisionId: afterLink.revisionId,
        seed: 'keep-me',
        engineVersion: ENGINE_VERSION,
        itemCount: 1,
        png: Buffer.from('png'),
        pngWidth: afterLink.recipe.canvas.width
      });

      const saved = store.savedDesigns.savePalette({ name: 'Live', colors: ['#00aa00', '#0000aa'] });
      expect(saved.created).toBe(false);
      expect(saved.propagated).toEqual([
        expect.objectContaining({
          recipe: revision.name,
          layerIndex: 0,
          created: true,
          colors: ['#00aa00', '#0000aa']
        })
      ]);

      const latest = store.getRevision(revision.name);
      expect(latest.revision).toBeGreaterThan(afterLink.revision);
      expect(layerPalette(latest.json)).toEqual(['#00aa00', '#0000aa']);

      // Old roll still points at the pre-propagation revision/colors.
      expect(store.getRollFeed(roll.id).revision).toBe(afterLink.revision);
      expect(layerPalette(store.getRevision(revision.name, afterLink.revision).json)).toEqual(['#aa0000']);
    } finally {
      store.close();
    }
  });

  it('rejects a competing create atomically without overwriting or propagating', () => {
    const { store, revision } = seedRecipe();
    try {
      const created = store.savedDesigns.createPalette({ name: 'Race', colors: ['#aa0000'] });
      expect(created.created).toBe(true);
      const linked = store.savedDesigns.applyPalette({
        palette: 'Race',
        recipe: revision.name,
        layerIndex: 0,
        mode: 'link'
      });
      const beforeConflict = store.getRevision(revision.name).revision;
      expect(beforeConflict).toBeGreaterThan(revision.revision);
      expect(linked.colors).toEqual(['#aa0000']);

      let conflict: unknown;
      try {
        store.savedDesigns.createPalette({ name: 'Race', colors: ['#00aa00'] });
      } catch (caught) {
        conflict = caught;
      }
      expect(conflict).toMatchObject({ status: 409 });
      expect((conflict as Error).message).toMatch(/already exists/);

      expect(store.savedDesigns.getPalette('Race').colors).toEqual(['#aa0000']);
      expect(store.getRevision(revision.name).revision).toBe(beforeConflict);
      expect(layerPalette(store.getRevision(revision.name).json)).toEqual(['#aa0000']);

      const overwritten = store.savedDesigns.overwritePalette({
        name: 'Race',
        colors: ['#00aa00']
      });
      expect(overwritten.created).toBe(false);
      expect(overwritten.propagated).toEqual([
        expect.objectContaining({
          recipe: revision.name,
          layerIndex: 0,
          created: true,
          colors: ['#00aa00']
        })
      ]);
      expect(layerPalette(store.getRevision(revision.name).json)).toEqual(['#00aa00']);
      expect(() => store.savedDesigns.overwritePalette({ name: 'Missing', colors: ['#123456'] })).toThrow(
        /no palette/
      );
    } finally {
      store.close();
    }
  });

  it('deleting a palette drops links but leaves recipe snapshots', () => {
    const { store, revision } = seedRecipe();
    try {
      store.savedDesigns.savePalette({ name: 'Temp', colors: ['#abcdef'] });
      store.savedDesigns.applyPalette({
        palette: 'Temp',
        recipe: revision.name,
        layerIndex: 0,
        mode: 'link'
      });
      store.savedDesigns.deletePalette('Temp');
      expect(store.savedDesigns.listPalettes()).toEqual([]);
      expect(layerPalette(store.getRevision(revision.name).json)).toEqual(['#abcdef']);
    } finally {
      store.close();
    }
  });

  it('withLayerPalette clones and rewrites only the target layer palette', () => {
    const recipe = JSON.parse(readFileSync(greenField, 'utf8'));
    const original = recipe.layers[0].designs.palette.slice();
    const next = withLayerPalette(recipe, 0, ['#000000']) as typeof recipe;
    expect(next.layers[0].designs.palette).toEqual(['#000000']);
    expect(recipe.layers[0].designs.palette).toEqual(original);
    expect(() => withLayerPalette(recipe, 9, ['#000000'])).toThrow(/no layer/);
  });
});
