import { buildPretzelTriangleDrawSteps, buildTriangleDrawSteps } from './steps.js';
import type { TemplateDocument, TemplateExample } from './types.js';

export const DEFAULT_TRIANGLE_SIDES = 3;

export const DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT: TemplateDocument = {
  kind: 'triangle',
  size: 120,
  inset: 0.5,
  sides: DEFAULT_TRIANGLE_SIDES,
  rotationDeg: 0,
  steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES)
};

export const TRIANGLE_TEMPLATE_EXAMPLES: TemplateExample[] = [
  {
    id: 'equilateral',
    name: 'Equilateral',
    description: 'Default circumcircle walk with inset 0.5.',
    document: { ...DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT, steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES) }
  },
  {
    id: 'large',
    name: 'Large radius',
    description: 'Wider circumcircle for a bigger triangle footprint.',
    document: {
      ...DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
      size: 180,
      steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES)
    }
  },
  {
    id: 'soft-bow',
    name: 'Soft bow',
    description: 'Inset above 0.5 bows each edge outward.',
    document: {
      ...DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
      inset: 0.62,
      steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES)
    }
  },
  {
    id: 'inward-curve',
    name: 'Inward curve',
    description: 'Inset below 0.5 pulls edges inward between vertices.',
    document: {
      ...DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
      inset: 0.38,
      steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES)
    }
  },
  {
    id: 'rotated',
    name: 'Rotated',
    description: 'Same equilateral path with a 45° rotation.',
    document: {
      ...DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
      rotationDeg: 45,
      steps: buildTriangleDrawSteps(DEFAULT_TRIANGLE_SIDES)
    }
  },
  {
    id: 'pretzel-triangle',
    name: 'Pretzel triangle',
    description:
      'Equilateral triangle with semicircle bows on the two sloped sides and short lines at the opposite ends.',
    document: {
      kind: 'triangle',
      size: 100,
      inset: 0.5,
      sides: DEFAULT_TRIANGLE_SIDES,
      rotationDeg: 0,
      steps: buildPretzelTriangleDrawSteps()
    }
  }
];

export function getTemplateExampleById(id: string): TemplateExample | undefined {
  return TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === id);
}
