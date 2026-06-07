export type PaperSizeUnit = 'mm' | 'in';

export interface PaperSizePreset {
  label: string;
  units: PaperSizeUnit;
  dimensions: [number, number];
}

/** Common print presets (subset of canvas-sketch paper-sizes). */
export const paperSizePresets: Record<string, PaperSizePreset> = {
  'business-card': { label: 'Business card', units: 'in', dimensions: [3.5, 2] },
  postcard: { label: 'Postcard', units: 'in', dimensions: [4, 6] },
  letter: { label: 'US Letter', units: 'in', dimensions: [8.5, 11] },
  'half-letter': { label: 'Half letter', units: 'in', dimensions: [5.5, 8.5] },
  legal: { label: 'US Legal', units: 'in', dimensions: [8.5, 14] },
  tabloid: { label: 'Tabloid', units: 'in', dimensions: [11, 17] },
  a6: { label: 'A6', units: 'mm', dimensions: [105, 148] },
  a5: { label: 'A5', units: 'mm', dimensions: [148, 210] },
  a4: { label: 'A4', units: 'mm', dimensions: [210, 297] },
  a3: { label: 'A3', units: 'mm', dimensions: [297, 420] },
  a2: { label: 'A2', units: 'mm', dimensions: [420, 594] },
  a1: { label: 'A1', units: 'mm', dimensions: [594, 841] }
};

export const paperSizePresetKeys = Object.keys(paperSizePresets) as (keyof typeof paperSizePresets)[];
