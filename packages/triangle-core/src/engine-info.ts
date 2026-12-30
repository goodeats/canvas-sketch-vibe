import { ENGINE_VERSION } from './version.js';

export interface EngineReleaseInfo {
  readonly version: string;
  readonly title: string;
  readonly summary: string;
  /** UTC date the retained engine implementation landed on dev. */
  readonly date: string;
  /** Stable feature or policy ids introduced by this release. */
  readonly gates: readonly string[];
}

/** Browser-safe catalog. The dispatcher drift test checks the same version order. */
export const ENGINE_RELEASES = [
  {
    version: '1.0.0',
    title: 'First frozen engine',
    summary: 'Draws seeded triangle layouts from recipe JSON.',
    date: '2026-11-07',
    gates: []
  },
  {
    version: '1.1.0',
    title: 'Match-stroke fill',
    summary: 'Lets a triangle use its outline color as its fill.',
    date: '2026-11-07',
    gates: ['match-stroke']
  },
  {
    version: '1.2.0',
    title: 'Multi-layer recipes',
    summary: 'Composites up to eight layers with per-layer opacity and blend.',
    date: '2026-11-07',
    gates: ['multiple-layers', 'item-budget']
  },
  {
    version: '1.3.0',
    title: 'Per-layer layout frames',
    summary: 'Positions and sizes each layer inside its own rectangle.',
    date: '2026-11-07',
    gates: ['layer-frame']
  },
  {
    version: '1.4.0',
    title: 'Pixel fill and stroke',
    summary: 'Samples an embedded PNG to color triangle fills and outlines.',
    date: '2026-11-10',
    gates: ['pixel-basis']
  },
  {
    version: '1.5.0',
    title: 'Tessellate layout',
    summary: 'Tiles the canvas with triangles that share edges.',
    date: '2026-11-10',
    gates: ['tessellate']
  },
  {
    version: '1.6.0',
    title: 'Line width ranges',
    summary: 'Gives each triangle a seeded line width within a range.',
    date: '2026-11-13',
    gates: ['line-width-range']
  },
  {
    version: '1.7.0',
    title: 'OKLCH color ranges',
    summary: 'Samples fill and stroke colors between two endpoints.',
    date: '2026-11-13',
    gates: ['color-range']
  },
  {
    version: '2.0.0',
    title: 'Match-stroke for color ranges',
    summary: 'Fills each triangle with the color sampled for its range-based stroke.',
    date: '2026-11-13',
    gates: ['match-stroke-range']
  },
  {
    version: '2.1.0',
    title: 'Pixel-conditional placement',
    summary: 'Skips or retries triangle placement based on pixels in a layer image.',
    date: '2026-11-14',
    gates: ['pixel-placement']
  },
  {
    version: '2.2.0',
    title: 'Trait lock from a base scene',
    summary: 'Keeps selected triangle traits from an earlier scene.',
    date: '2026-11-22',
    gates: ['base-scene']
  },
  {
    version: '2.3.0',
    title: 'Tone and PNG limits',
    summary: 'Changes lightness where a pixel condition matches and caps decoded PNGs at 512 KiB.',
    date: '2026-11-28',
    gates: ['pixel-tone', 'png-legacy-base64']
  },
  {
    version: '2.4.0',
    title: 'Placement sample points',
    summary: 'Checks triangle centers, vertices, or both for pixel-conditional placement.',
    date: '2026-11-28',
    gates: ['placement-sample']
  },
  {
    version: '2.5.0',
    title: 'Seeded fields',
    summary: 'Varies size, rotation, lightness, and density across the canvas.',
    date: '2026-11-28',
    gates: ['fields']
  },
  {
    version: '2.6.0',
    title: 'Stable layouts with jitter',
    summary: 'Keeps grid and tessellate cell indices stable while allowing seeded offsets.',
    date: '2026-11-28',
    gates: ['layout-jitter']
  },
  {
    version: '2.7.0',
    title: 'Tessellate seam hairline',
    summary: 'Covers anti-aliasing seams between tiles that have no stroke.',
    date: '2026-12-08',
    gates: []
  },
  {
    version: '2.8.0',
    title: 'Framed tessellate clip',
    summary: 'Clips fitted tessellations to the layer frame and accepts compass N.',
    date: '2026-12-08',
    gates: ['tessellate-north']
  },
  {
    version: '2.9.0',
    title: 'Rotatable tessellate lattice',
    summary: 'Rotates the whole tessellate lattice while keeping the frame filled.',
    date: '2026-12-09',
    gates: ['tessellate-angle']
  },
  {
    version: '2.10.0',
    title: 'Per-layer rotate',
    summary: 'Rotates any layout around its layer frame center.',
    date: '2026-12-10',
    gates: ['layer-transform-rotate']
  },
  {
    version: '2.11.0',
    title: 'Stackable fills and strokes',
    summary: 'Lets a layer stack multiple fills and strokes with per-paint opacity and visibility.',
    date: '2026-12-12',
    gates: ['paint-lists']
  },
  {
    version: '2.12.0',
    title: 'Stackable design lists',
    summary:
      'Lets every layer design type store stacked variants with eye toggles; topmost visible wins except paints.',
    date: '2026-12-13',
    gates: ['design-lists']
  },
  {
    version: '2.13.0',
    title: 'Weighted palette entries',
    summary:
      'Lets palette slots use { color, weight } so palette-random can favour ground colours without repeating hex values.',
    date: '2026-12-13',
    gates: ['weighted-palette']
  },
  {
    version: '2.14.0',
    title: 'Eased wave fields',
    summary:
      'Wave fields can ease into peaks and troughs, so triangles on a fixed grid can grow and shrink in a seamless loop.',
    date: '2026-12-14',
    gates: ['wave-easing']
  },
  {
    version: '2.15.0',
    title: 'Sierpinski gasket layout',
    summary:
      'Adds layout style sierpinski: a classic recursive gasket fitted to the layer frame, with stable depth-first cell indices and no extra RNG.',
    date: '2026-12-19',
    gates: ['sierpinski']
  },
  {
    version: '2.16.0',
    title: 'Seeded cell skipping',
    summary:
      'Grid, tessellate and Sierpinski layouts can skip cells with skipRatio (0–1, default 0). Set the same skipSeed string and ratio on matching layouts to share gaps across layers and rolls. Omit skipSeed to vary gaps by roll and layer.',
    date: '2026-12-22',
    gates: ['cell-skip']
  },
  {
    version: '2.17.0',
    title: 'Layer regions',
    summary:
      'Clip any layer to an inset box, circle, ellipse, polygon or band in canvas percentages. Set invert to keep the outside.',
    date: '2026-12-22',
    gates: ['layer-region']
  },
  {
    version: '2.18.0',
    title: 'Independent palette skips',
    summary:
      'Set skip to true on individual fills or strokes to add an empty slot to palette loops and random draws. For random draws, skipWeight defaults to 1.',
    date: '2026-12-23',
    gates: ['palette-skip']
  },
  {
    version: '2.19.0',
    title: 'Shared layer designs',
    summary: 'Recipes can share design defaults and reference another layer by name or index.',
    date: '2026-12-23',
    gates: ['shared-designs']
  },
  {
    version: '2.20.0',
    title: 'Flow layout',
    summary: 'Place shapes along seeded flow fields and optionally turn them along the current.',
    date: '2026-12-29',
    gates: ['flow']
  },
  {
    version: '2.21.0',
    title: 'Parametric shapes',
    summary:
      'Choose nested triangles, chevrons or regular polygons in designs.template. Omit the template for triangles.',
    date: '2026-12-30',
    gates: ['parametric-shapes']
  },
  {
    version: '2.22.0',
    title: 'Surface textures',
    summary:
      'Apply grain, eight-by-eight Bayer palette dithering and ribbed glass in recipe order. Textured SVGs embed a canvas-resolution PNG.',
    date: '2026-12-30',
    gates: ['surface']
  }
] as const satisfies readonly EngineReleaseInfo[];

export type ReleasedEngineVersion = (typeof ENGINE_RELEASES)[number]['version'];
export const RELEASED_ENGINE_VERSIONS: readonly ReleasedEngineVersion[] = ENGINE_RELEASES.map(
  ({ version }) => version
);
export const ENGINE_RELEASE_CATALOG = { latest: ENGINE_VERSION, releases: ENGINE_RELEASES };

export function engineReleaseAnchor(version: string): string {
  return version.replaceAll('.', '-');
}

export function formatEngineReleaseLead(info: EngineReleaseInfo): string {
  return `### ${info.version}\n\n**${info.title}** · ${info.date}\n\n${info.summary}`;
}

export { ENGINE_VERSION };
