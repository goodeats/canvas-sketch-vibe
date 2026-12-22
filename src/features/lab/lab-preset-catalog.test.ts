import assert from 'node:assert/strict';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { describe, it } from 'vitest';
import { galleryPreset, matchesPreset } from './lab-preset-catalog';

describe('Lab preset gallery', () => {
  it('keeps every shipped preset searchable with six featured choices', () => {
    const catalog = listPresets().map(galleryPreset);
    assert.equal(catalog.filter((preset) => preset.featured !== undefined).length, 6);
    for (const preset of catalog) assert.ok(matchesPreset(preset, preset.name));
  });

  it('files a new fixture under More and matches its title and description', () => {
    const preset = galleryPreset({ name: 'future-blue-grid', description: 'Triangles and shadows' });
    assert.equal(preset.title, 'Future Blue Grid');
    assert.equal(preset.group, 'More');
    assert.equal(preset.featured, undefined);
    assert.ok(matchesPreset(preset, 'blue shadows'));
    assert.ok(!matchesPreset(preset, 'blue print'));
  });
});
