export const placementModes = {
  scatter: 'Scatter',
  burst: 'Burst',
  bands: 'Bands'
} as const;

export const sketchTypes = {
  triangleField: {
    label: 'Triangle Field',
    description: 'A balanced scatter of flat-shaded triangles across the viewport.',
    layered: false
  },
  layeredTriangleField: {
    label: 'Layered Triangle Field',
    description: 'A denser field with more depth, fog, and subtle motion.',
    layered: true
  },
  burstTriangleField: {
    label: 'Burst Triangle Field',
    description: 'Triangles radiate outward from the center in a brighter, poster-like composition.',
    layered: true
  },
  bandsTriangleField: {
    label: 'Bands Triangle Field',
    description: 'Triangles align into soft horizontal bands for a more graphic layout.',
    layered: false
  }
} as const;
