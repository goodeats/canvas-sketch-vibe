import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { type FocusTarget, matchFocusTargets } from './lab-focus-targets';

function first(query: string, layerCount = 3): FocusTarget | undefined {
  return matchFocusTargets(query, layerCount)[0];
}

describe('lab focus targets', () => {
  it('trims and matches case-insensitively', () => {
    assert.equal(first('  PALETTE  ')?.path, 'layers.0.designs.palette');
  });

  it('returns nothing for empty or unknown text', () => {
    assert.deepEqual(matchFocusTargets('', 3), []);
    assert.deepEqual(matchFocusTargets('   ', 3), []);
    assert.deepEqual(matchFocusTargets('not a control', 3), []);
  });

  it('resolves a bare design word to the first layer', () => {
    assert.equal(first('palette')?.path, 'layers.0.designs.palette');
    assert.equal(first('fill')?.path, 'layers.0.designs.fill.basis');
    assert.equal(first('line')?.path, 'layers.0.designs.line.width');
    assert.equal(first('line')?.label, 'Layer 1 line');
  });

  it('accepts layer 2, 2, and l2 prefixes', () => {
    assert.equal(first('layer 2 fill')?.path, 'layers.1.designs.fill.basis');
    assert.equal(first('2 fill')?.path, 'layers.1.designs.fill.basis');
    assert.equal(first('l2 fill')?.path, 'layers.1.designs.fill.basis');
    assert.equal(first('layer 2')?.anchor, 'layers.1');
    assert.equal(first('2')?.anchor, 'layers.1');
    assert.equal(first('l2')?.anchor, 'layers.1');
  });

  it('returns nothing for out-of-range layer numbers', () => {
    assert.deepEqual(matchFocusTargets('layer 0 fill', 3), []);
    assert.deepEqual(matchFocusTargets('layer 4 fill', 3), []);
    assert.deepEqual(matchFocusTargets('9 fill', 3), []);
    assert.deepEqual(matchFocusTargets('layer 1 fill', 0), []);
  });

  it('uses the anchors added to the UI', () => {
    assert.equal(first('seed')?.anchor, 'seed');
    assert.equal(first('recipe json')?.anchor, 'recipe-json');
    assert.equal(first('json')?.anchor, 'recipe-json');
    assert.equal(first('canvas')?.anchor, 'canvas');
  });

  it('maps global controls to their existing Field paths', () => {
    assert.equal(first('name')?.path, 'name');
    assert.equal(first('background')?.path, 'canvas.background');
    assert.equal(first('width')?.path, 'canvas.width');
    assert.equal(first('height')?.path, 'canvas.height');
    assert.equal(first('engine')?.path, 'engineVersion');
  });

  it('reads the real control paths for layer aliases', () => {
    assert.equal(first('layer 1 layout')?.path, 'layers.0.designs.layout.style');
    assert.equal(first('layer 1 rotate')?.path, 'layers.0.transform.rotate');
    assert.equal(first('layer 1 size')?.path, 'layers.0.designs.size.min');
    assert.equal(first('layer 1 palette')?.path, 'layers.0.designs.palette');
    assert.equal(first('layer 1 image')?.path, 'layers.0.designs.image');
    assert.equal(first('layer 1 tone')?.path, 'layers.0.designs.tone');
    assert.equal(first('layer 1 stroke')?.path, 'layers.0.designs.stroke.basis');
    assert.equal(first('layer 1 blend')?.path, 'layers.0.blend');
  });

  it('ranks exact words above prefixes and substrings', () => {
    assert.equal(first('pal')?.path, 'layers.0.designs.palette');
    assert.equal(first('alette')?.path, 'layers.0.designs.palette');
    assert.equal(first('name')?.label, 'Name');
  });

  it('finds specific fields and the control that reveals a conditional field', () => {
    assert.equal(first('layer 2 size max')?.path, 'layers.1.designs.size.max');
    assert.equal(first('layer 2 frame width')?.path, 'layers.1.frame.width');
    assert.equal(first('layer 2 frame width')?.fallbackPath, 'layers.1.frame');
    assert.equal(first('layer 2 palette 4')?.path, 'layers.1.designs.palette.3');
    assert.equal(first('fill color 2')?.path, 'layers.0.designs.fill.colors.1');
    assert.equal(first('tone amount')?.path, 'layers.0.designs.tone.amount');
  });

  it('caps suggestions at six', () => {
    const targets = matchFocusTargets('layer', 8);
    assert.equal(targets.length, 6);
    assert.deepEqual(
      targets.map((target) => target.anchor),
      ['layers.0', 'layers.1', 'layers.2', 'layers.3', 'layers.4', 'layers.5']
    );
  });

  it('lists only layer rows when searching for layer', () => {
    assert.deepEqual(
      matchFocusTargets('layer', 2).map((target) => target.label),
      ['Layer 1', 'Layer 2']
    );
  });
});
