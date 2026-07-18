import {
  buildCircumcirclePolygonDocument,
  buildCircumcirclePolygonShape
} from './circumcircle-polygon.js';
import { createTemplateLayer } from './layers.js';
import {
  buildDiamondSquareDrawSteps,
  buildDiamondTopSemicircleSteps,
  buildRoundedTriangleDrawSteps,
  buildScallopFlowerDrawSteps,
  buildShieldDrawSteps,
  buildStarDrawSteps,
  buildTeardropDrawSteps,
  starInnerFactor
} from './shapes.js';
import {
  buildPretzDrawSteps,
  buildPretzelStage0DrawSteps,
  buildPretzelStage1DrawSteps,
  buildPretzelTriangleDrawSteps
} from './steps.js';
import type { TemplateDocument, TemplateExample, TemplateLayerShape } from './types.js';

export const DEFAULT_TRIANGLE_SIDES = 3;

function singleLayerDocument(name: string, shape: TemplateLayerShape): TemplateDocument {
  const layer = createTemplateLayer(name, shape);
  return { layers: [layer], activeLayerId: layer.id };
}

const triangleOnSquareSquare = createTemplateLayer(
  'Square',
  buildCircumcirclePolygonShape({ sides: 4, size: 150 })
);
const triangleOnSquareTriangle = createTemplateLayer(
  'Triangle',
  buildCircumcirclePolygonShape({ sides: 3, size: 95 })
);

export const DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT: TemplateDocument = buildCircumcirclePolygonDocument({
  sides: DEFAULT_TRIANGLE_SIDES
});

export const TRIANGLE_TEMPLATE_EXAMPLES: TemplateExample[] = [
  {
    id: 'equilateral',
    name: 'Equilateral',
    description: 'Three vertices — flat inset cos(π/3) = 0.5.',
    document: buildCircumcirclePolygonDocument({ sides: 3 })
  },
  {
    id: 'triangle-on-square',
    name: 'Triangle on square',
    description: 'Two layers — square base with a smaller triangle on top.',
    document: {
      layers: [triangleOnSquareSquare, triangleOnSquareTriangle],
      activeLayerId: triangleOnSquareTriangle.id
    }
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    description: 'Six vertices — flat inset cos(π/6) ≈ 0.866.',
    document: buildCircumcirclePolygonDocument({ sides: 6 })
  },
  {
    id: 'pentagon',
    name: 'Pentagon',
    description: 'Five vertices — flat inset cos(π/5) ≈ 0.809.',
    document: buildCircumcirclePolygonDocument({ sides: 5 })
  },
  {
    id: 'octagon',
    name: 'Octagon',
    description: 'Eight vertices — flat inset cos(π/8) ≈ 0.924.',
    document: buildCircumcirclePolygonDocument({ sides: 8 })
  },
  {
    id: 'five-point-star',
    name: 'Five-point star',
    description: 'Alternating outer radius and inner inset — no absolute coords.',
    document: singleLayerDocument('Star', {
      kind: 'triangle',
      size: 120,
      inset: starInnerFactor(5),
      sides: 5,
      rotationDeg: 0,
      steps: buildStarDrawSteps(5, starInnerFactor(5))
    })
  },
  {
    id: 'six-point-star',
    name: 'Six-point star',
    description: 'Star of David style — six tips with computed inner ratio.',
    document: singleLayerDocument('Star', {
      kind: 'triangle',
      size: 120,
      inset: starInnerFactor(6),
      sides: 6,
      rotationDeg: 0,
      steps: buildStarDrawSteps(6, starInnerFactor(6))
    })
  },
  {
    id: 'rounded-triangle',
    name: 'Rounded triangle',
    description: 'Absolute coords + cubic beziers bowing each edge outward.',
    document: singleLayerDocument('Rounded triangle', {
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: 3,
      rotationDeg: 0,
      steps: buildRoundedTriangleDrawSteps()
    })
  },
  {
    id: 'shield',
    name: 'Shield',
    description: 'Flat base with mirrored curves to a top point.',
    document: singleLayerDocument('Shield', {
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: 3,
      rotationDeg: 0,
      steps: buildShieldDrawSteps()
    })
  },
  {
    id: 'scallop-flower',
    name: 'Scallop flower',
    description: 'Eight repeating bezier petals on a ring.',
    document: singleLayerDocument('Flower', {
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: 8,
      rotationDeg: 0,
      steps: buildScallopFlowerDrawSteps(8)
    })
  },
  {
    id: 'teardrop',
    name: 'Teardrop',
    description: 'Asymmetric blob — two beziers per side of a closed loop.',
    document: singleLayerDocument('Teardrop', {
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: 3,
      rotationDeg: 0,
      steps: buildTeardropDrawSteps()
    })
  },
  {
    id: 'heart',
    name: 'Diamond square',
    description:
      'Square rotated 45° (layer 1) plus upper semicircle on the left↔right waist through the top vertex (layer 2).',
    document: (() => {
      const diamondShape = {
        kind: 'triangle' as const,
        size: 120,
        inset: 0.5,
        sides: 3,
        rotationDeg: 0,
        steps: buildDiamondSquareDrawSteps()
      };
      const diamond = createTemplateLayer('Diamond', diamondShape);
      const topArc = createTemplateLayer('Top semicircle', {
        ...diamondShape,
        steps: buildDiamondTopSemicircleSteps()
      });

      return {
        layers: [diamond, topArc],
        activeLayerId: topArc.id
      };
    })()
  },
  {
    id: 'large',
    name: 'Large radius',
    description: 'Wider circumcircle for a bigger triangle footprint.',
    document: buildCircumcirclePolygonDocument({ sides: 3, size: 180 })
  },
  {
    id: 'soft-bow',
    name: 'Soft bow',
    description: 'Triangle with +0.12 bow above flat inset — edges bow outward.',
    document: buildCircumcirclePolygonDocument({ sides: 3, bow: 0.12 })
  },
  {
    id: 'inward-curve',
    name: 'Inward curve',
    description: 'Triangle with −0.12 bow below flat inset — edges pull inward.',
    document: buildCircumcirclePolygonDocument({ sides: 3, bow: -0.12 })
  },
  {
    id: 'rotated',
    name: 'Rotated',
    description: 'Same equilateral path with a 45° rotation.',
    document: buildCircumcirclePolygonDocument({ sides: 3, rotationDeg: 45 })
  },
  {
    id: 'pretz',
    name: 'Pretz',
    description: 'Pretzel from scratch — one lineTo to the circumcircle (radius × 1).',
    document: singleLayerDocument('Pretz', {
      kind: 'triangle',
      size: 120,
      inset: 0.5,
      sides: DEFAULT_TRIANGLE_SIDES,
      rotationDeg: 0,
      steps: buildPretzDrawSteps()
    })
  },
  {
    id: 'pretzel-stage-0',
    name: 'Pretzel stage 0',
    description: 'Flat-base triangle scaffold with corner legs — no lobes yet.',
    document: singleLayerDocument('Pretzel stage 0', {
      kind: 'triangle',
      size: 100,
      inset: 0.5,
      sides: DEFAULT_TRIANGLE_SIDES,
      rotationDeg: 0,
      steps: buildPretzelStage0DrawSteps()
    })
  },
  {
    id: 'pretzel-stage-1',
    name: 'Pretzel stage 1',
    description: 'Scaffold plus one outward Bezier lobe on the left sloped side.',
    document: singleLayerDocument('Pretzel stage 1', {
      kind: 'triangle',
      size: 100,
      inset: 0.5,
      sides: DEFAULT_TRIANGLE_SIDES,
      rotationDeg: 0,
      steps: buildPretzelStage1DrawSteps()
    })
  },
  {
    id: 'pretzel-triangle',
    name: 'Pretzel triangle',
    description: 'Both sloped sides bow outward through Bezier lobes that meet at the top apex.',
    document: singleLayerDocument('Pretzel triangle', {
      kind: 'triangle',
      size: 100,
      inset: 0.5,
      sides: DEFAULT_TRIANGLE_SIDES,
      rotationDeg: 0,
      steps: buildPretzelTriangleDrawSteps()
    })
  }
];

export function getTemplateExampleById(id: string): TemplateExample | undefined {
  return TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === id);
}
