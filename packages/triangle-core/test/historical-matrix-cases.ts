/** Compact recipes covering every legacy fill/stroke basis, rotate basis, size format, and a non-square canvas. */

const palette = ['#ff3b5c', '#ffd166', '#06d6a0'];

const baseDesigns = {
  layout: { style: 'grid' as const, rows: 2, columns: 2 },
  size: { min: 24, max: 24, format: 'pixel' as const, basis: 'canvas-width' as const },
  palette,
  fill: { basis: 'defined' as const, color: '#ff3b5c' },
  stroke: { basis: 'none' as const },
  line: { width: 2, format: 'pixel' as const, basis: 'size' as const },
  rotate: { basis: 'defined' as const, value: 0 }
};

function recipe(
  id: string,
  designs: Record<string, unknown>,
  canvas: { width: number; height: number; background: string } = {
    width: 200,
    height: 200,
    background: '#1b2a4a'
  }
) {
  return {
    id,
    recipe: {
      schemaVersion: 1,
      name: id,
      canvas,
      layers: [{ designs: { ...baseDesigns, ...designs } }]
    }
  };
}

const fillBases = [
  { basis: 'none' },
  { basis: 'defined', color: '#ff3b5c' },
  { basis: 'random' },
  { basis: 'palette-selected' },
  { basis: 'palette-random' },
  { basis: 'palette-loop' },
  { basis: 'palette-loop-reverse' }
] as const;

const strokeBases = [
  { basis: 'defined', color: '#ffffff' },
  { basis: 'random' },
  { basis: 'palette-selected' },
  { basis: 'palette-random' },
  { basis: 'palette-loop' },
  { basis: 'palette-loop-reverse' }
] as const;

const rotateBases = [
  { basis: 'defined', value: 45 },
  { basis: 'defined', value: 'NW' as const },
  { basis: 'random', min: 10, max: 80 },
  { basis: 'values-random', values: [0, 90, 'E'] },
  { basis: 'values-loop', values: ['N', 'E', 'S', 'W'] },
  { basis: 'values-loop-reverse', values: ['N', 'E', 'S', 'W'] }
] as const;

export const historicalMatrixCases = [
  ...fillBases.map((fill) =>
    recipe(`fill-${fill.basis}`, {
      fill,
      stroke: fill.basis === 'none' ? { basis: 'defined', color: '#ffffff' } : { basis: 'none' }
    })
  ),
  ...strokeBases.map((stroke) => recipe(`stroke-${stroke.basis}`, { stroke })),
  ...rotateBases.map((rotate, index) => recipe(`rotate-${rotate.basis}-${index}`, { rotate })),
  recipe('size-percent-canvas-width', {
    size: { min: 8, max: 12, format: 'percent', basis: 'canvas-width' }
  }),
  recipe('size-percent-canvas-height', {
    size: { min: 10, max: 18, format: 'percent', basis: 'canvas-height' }
  }),
  recipe('size-pixel', { size: { min: 16, max: 32, format: 'pixel', basis: 'canvas-width' } }),
  recipe('layout-random', { layout: { style: 'random', count: 5 } }),
  recipe(
    'canvas-nonsquare',
    { layout: { style: 'grid', rows: 3, columns: 2 } },
    { width: 160, height: 240, background: '#0b0b12' }
  )
];

export function seedsFor(id: string): string[] {
  const random = /random|layout-random|size-percent|size-pixel/.test(id);
  return random ? ['golden', 'alt'] : ['golden'];
}
