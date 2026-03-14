import { createTriangleFieldV1 } from './triangle-field-v1.js';
import { createTriangleFieldV2 } from './triangle-field-v2.js';

const sketches = {
  'triangle-field-v1': {
    label: 'Triangle Field V1',
    description: 'A first pass with crisp, flat-shaded triangles distributed across the viewport.',
    mount: createTriangleFieldV1
  },
  'triangle-field-v2': {
    label: 'Triangle Field V2',
    description: 'A denser composition with layered depth, brighter accents, and more dramatic tilt.',
    mount: createTriangleFieldV2
  }
};

export const activeSketchId = 'triangle-field-v2';
export const activeSketch = sketches[activeSketchId];
export const availableSketches = sketches;
