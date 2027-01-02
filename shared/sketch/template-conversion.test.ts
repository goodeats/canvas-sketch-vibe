import { expect, it } from 'vitest';
import { getTemplateExampleById } from '../templates/index.js';
import { getDefaultSketchParams } from './defaults.js';
import { buildSketchInputFromTemplate, buildTemplateInputFromSketch } from './template-conversion.js';

const hexagon = getTemplateExampleById('hexagon')!;

it('keeps the starter id on a sketch started from a starter', () => {
  expect(buildSketchInputFromTemplate(hexagon).params?.templateExampleId).toBe('hexagon');
});

it('copies the shape, so changing the template in memory leaves the sketch alone', () => {
  const template = structuredClone(hexagon);
  const input = buildSketchInputFromTemplate(template);
  template.document.layers[0]!.sides = 3;
  expect(input.params?.templateDocument).toEqual(hexagon.document);
});

it('keeps the size when a template becomes a sketch and then a template again', () => {
  const params = {
    ...getDefaultSketchParams('triangleField'),
    ...buildSketchInputFromTemplate(hexagon).params
  };
  expect(buildTemplateInputFromSketch({ params }, 'Back').document.layers[0]?.size).toBe(
    hexagon.document.layers[0]!.size
  );
});

it('saves the shape the sketch draws, not the starter it began from', () => {
  const own = structuredClone(hexagon.document);
  own.layers[0]!.name = 'Edited by hand';
  const params = {
    ...getDefaultSketchParams('triangleField'),
    templateExampleId: 'five-point-star',
    templateDocument: own
  };
  expect(buildTemplateInputFromSketch({ params }, 'Mine').document.layers[0]?.name).toBe('Edited by hand');
});

it.each([
  [
    'percent of the canvas',
    { sizeFormat: 'percent', sizeBasis: 'canvasHeight', sizeMin: 5, sizeMax: 15 },
    100
  ],
  ['too large for the size control', { sizeFormat: 'pixel', sizeMin: 900, sizeMax: 900 }, 400],
  ['too small for the size control', { sizeFormat: 'pixel', sizeMin: 1, sizeMax: 1 }, 8]
] as const)('sizes the template from the sketch: %s', (_case, size, expected) => {
  const params = { ...getDefaultSketchParams('triangleField'), canvasHeight: 1000, ...size };
  expect(buildTemplateInputFromSketch({ params }, 'Sized').document.layers[0]?.size).toBeCloseTo(expected);
});
