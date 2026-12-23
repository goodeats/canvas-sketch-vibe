import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import {
  addDesignStackEntry,
  commitStackEntryFromView,
  getDesignStack,
  layerViewForStackEntry
} from '../lab-design-stacks';
import { blankLayer } from '../lab-draft';
import { summarizeDesignStackEntry } from './design-stack-summary';
import { changePaintBasis, setSkip } from './paint-skip';
import { PaintSkipFields } from './paint-skip-fields';

it.each(['fill', 'stroke'] as const)('gates %s skip and shows weight only for random draws', (kind) => {
  const layer = blankLayer();
  const paint = { basis: 'palette-random', skip: true };
  layer.designs[kind] = paint;
  const render = (engineVersion: string) =>
    renderToStaticMarkup(
      createElement(PaintSkipFields, {
        kind,
        engineVersion,
        layer,
        prefix: 'layers.0',
        issues: [],
        edit: () => {}
      })
    );
  expect(render('2.17.0')).not.toContain('checkbox');
  expect(render('2.18.0')).toContain('Skip weight');
  for (const basis of ['palette-loop', 'palette-loop-reverse']) {
    paint.basis = basis;
    expect(render('2.18.0')).toContain('checkbox');
    expect(render('2.18.0')).not.toContain('Skip weight');
  }
  paint.basis = 'palette-selected';
  expect(render('2.18.0')).not.toContain('checkbox');
});

it('keeps skip independent and removes unsupported fields on mode changes and toggle off', () => {
  const layer = blankLayer();
  const stroke = { basis: 'palette-random', skip: true, skipWeight: 3 };
  layer.designs.stroke = stroke;
  layer.designs.fill = { ...stroke };
  changePaintBasis(layer, 'fill', 'palette-loop', '2.18.0');
  expect(layer.designs.fill).toEqual({ basis: 'palette-loop', skip: true });
  expect(summarizeDesignStackEntry('fills', layer.designs.fill, 0).detail).toContain('+ skip');
  expect(stroke.skipWeight).toBe(3);
  changePaintBasis(layer, 'fill', 'none', '2.18.0');
  expect(layer.designs.fill).toEqual({ basis: 'none' });
  setSkip(stroke, false);
  expect(stroke).toEqual({ basis: 'palette-random' });
});

it.each(['fills', 'strokes'] as const)('commits skip only to the selected %s row', (kind) => {
  const layer = blankLayer();
  layer.designs.stroke = { basis: 'palette-random' };
  const index = addDesignStackEntry(layer, kind);
  const view = layerViewForStackEntry(layer, kind, index);
  const paint = kind === 'fills' ? view.designs.fill : view.designs.stroke;
  if (!paint) throw new Error('Missing paint');
  setSkip(paint, true);
  commitStackEntryFromView(layer, kind, index, view);
  const rows = getDesignStack(layer, kind);
  expect(rows?.[0]?.skip).toBeUndefined();
  expect(rows?.[index]?.skip).toBe(true);
});
