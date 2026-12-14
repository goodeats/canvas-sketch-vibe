import type { LabPresetOption } from '@shared/rolls/lab';

export const presetGroups = [
  'Starter',
  'Layouts',
  'Color',
  'Layers',
  'Fields',
  'Image-aware',
  'Plotter and print',
  'More'
] as const;

type PresetGroup = (typeof presetGroups)[number];
type PresetMetadata = { title: string; group: PresetGroup; featured?: number };

const curated: Record<string, PresetMetadata | undefined> = {
  'green-field': { title: 'Green Field', group: 'Starter', featured: 1 },
  'grid-minimal': { title: 'Minimal Grid', group: 'Starter', featured: 2 },
  'iphone-portrait': { title: 'iPhone Portrait', group: 'Starter', featured: 3 },
  'layered-stroke': { title: 'Layered Stroke', group: 'Layers', featured: 4 },
  'color-range': { title: 'Color Range', group: 'Color', featured: 5 },
  'fields-flow-gradient': { title: 'Flow Gradient', group: 'Fields', featured: 6 },
  'grid-jitter': { title: 'Jittered Grid', group: 'Layouts' },
  'offset-grids': { title: 'Offset Grids', group: 'Layouts' },
  'tessellate-framed': { title: 'Framed Tessellation', group: 'Layouts' },
  'tessellate-grout': { title: 'Tessellation With Grout', group: 'Layouts' },
  'tessellate-jitter': { title: 'Jittered Tessellation', group: 'Layouts' },
  'color-range-lightness': { title: 'Lightness Range', group: 'Color' },
  'color-range-stroke': { title: 'Stroke Color Range', group: 'Color' },
  'cyan-outlines': { title: 'Cyan Outlines', group: 'Color' },
  'paint-stack': { title: 'Paint Stack', group: 'Color' },
  'design-stack': { title: 'Design Stack', group: 'Layouts' },
  'multiply-over-light': { title: 'Multiply Over Light', group: 'Layers' },
  'screen-over-dark': { title: 'Screen Over Dark', group: 'Layers' },
  'fields-linear-colour': { title: 'Lightness Gradient', group: 'Fields' },
  'fields-noise-size': { title: 'Noise Sizes', group: 'Fields' },
  'fields-radial-rotation': { title: 'Radial Rotation', group: 'Fields' },
  'fields-wave-density': { title: 'Wave Density', group: 'Fields' },
  'poster-mosaic-grid': { title: 'Poster Mosaic Grid', group: 'Image-aware' },
  'poster-mosaic-random': { title: 'Scattered Poster Mosaic', group: 'Image-aware' },
  'tone-darken-quadrant': { title: 'Darken a Quadrant', group: 'Image-aware' },
  'plot-tessellate': { title: 'Plotter Tessellation', group: 'Plotter and print' }
};

export type GalleryPreset = LabPresetOption & PresetMetadata;

export function galleryPreset(preset: LabPresetOption): GalleryPreset {
  const details = Object.hasOwn(curated, preset.name) ? curated[preset.name] : undefined;
  return {
    ...preset,
    ...(details ?? {
      title: preset.name.replace(
        /(^|-)(\w)/g,
        (_, separator: string, first: string) => `${separator ? ' ' : ''}${first.toUpperCase()}`
      ),
      group: 'More'
    })
  };
}

export function matchesPreset(preset: GalleryPreset, query: string): boolean {
  const searchable =
    `${preset.name} ${preset.title} ${preset.group} ${preset.description ?? ''}`.toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => searchable.includes(term));
}
