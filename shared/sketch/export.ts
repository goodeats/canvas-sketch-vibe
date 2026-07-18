import { paperSizePresets, type PaperSizeUnit } from './paper-sizes.js';

export type ExportUnit = 'px' | PaperSizeUnit;
export type ExportDimensionMode = 'frame' | 'preset' | 'custom';
export type ExportOrientation = 'portrait' | 'landscape';
export type ExportEncoding = 'image/png' | 'image/jpeg' | 'image/webp';

export interface SketchExportSettings {
  dimensionMode: ExportDimensionMode;
  preset: string;
  customWidth: number;
  customHeight: number;
  units: ExportUnit;
  pixelsPerInch: number;
  bleed: number;
  orientation: ExportOrientation;
  encoding: ExportEncoding;
  encodingQuality: number;
  filePrefix: string;
}

export interface ResolvedExportSize {
  pixelWidth: number;
  pixelHeight: number;
  trimWidth: number;
  trimHeight: number;
  bleed: number;
  units: ExportUnit;
  pixelsPerInch: number;
}

export const DEFAULT_EXPORT_SETTINGS: SketchExportSettings = {
  dimensionMode: 'frame',
  preset: 'a4',
  customWidth: 8.5,
  customHeight: 11,
  units: 'in',
  pixelsPerInch: 300,
  bleed: 0,
  orientation: 'portrait',
  encoding: 'image/png',
  encodingQuality: 0.92,
  filePrefix: 'sketch'
};

export function mergeExportSettings(incoming?: Partial<SketchExportSettings>): SketchExportSettings {
  if (!incoming) {
    return { ...DEFAULT_EXPORT_SETTINGS };
  }

  return {
    ...DEFAULT_EXPORT_SETTINGS,
    ...incoming,
    dimensionMode: isExportDimensionMode(incoming.dimensionMode)
      ? incoming.dimensionMode
      : DEFAULT_EXPORT_SETTINGS.dimensionMode,
    units: isExportUnit(incoming.units) ? incoming.units : DEFAULT_EXPORT_SETTINGS.units,
    orientation: isExportOrientation(incoming.orientation)
      ? incoming.orientation
      : DEFAULT_EXPORT_SETTINGS.orientation,
    encoding: isExportEncoding(incoming.encoding)
      ? incoming.encoding
      : DEFAULT_EXPORT_SETTINGS.encoding,
    preset:
      typeof incoming.preset === 'string' && incoming.preset.trim()
        ? incoming.preset
        : DEFAULT_EXPORT_SETTINGS.preset,
    filePrefix:
      typeof incoming.filePrefix === 'string' && incoming.filePrefix.trim()
        ? incoming.filePrefix
        : DEFAULT_EXPORT_SETTINGS.filePrefix
  };
}

function isExportDimensionMode(value: unknown): value is ExportDimensionMode {
  return value === 'frame' || value === 'preset' || value === 'custom';
}

function isExportUnit(value: unknown): value is ExportUnit {
  return value === 'px' || value === 'in' || value === 'mm';
}

function isExportOrientation(value: unknown): value is ExportOrientation {
  return value === 'portrait' || value === 'landscape';
}

function isExportEncoding(value: unknown): value is ExportEncoding {
  return value === 'image/png' || value === 'image/jpeg' || value === 'image/webp';
}

export function convertDistance(
  value: number,
  from: ExportUnit,
  to: ExportUnit,
  pixelsPerInch: number
): number {
  const toPx = (amount: number, unit: ExportUnit): number => {
    switch (unit) {
      case 'px':
        return amount;
      case 'in':
        return amount * pixelsPerInch;
      case 'mm':
        return (amount / 25.4) * pixelsPerInch;
      default:
        return amount;
    }
  };

  const fromPx = (px: number, unit: ExportUnit): number => {
    switch (unit) {
      case 'px':
        return px;
      case 'in':
        return px / pixelsPerInch;
      case 'mm':
        return (px / pixelsPerInch) * 25.4;
      default:
        return px;
    }
  };

  return fromPx(toPx(value, from), to);
}

function resolveTrimDimensions(settings: SketchExportSettings): {
  width: number;
  height: number;
  units: ExportUnit;
} {
  if (settings.dimensionMode === 'preset') {
    const preset = paperSizePresets[settings.preset];
    if (!preset) {
      return {
        width: settings.customWidth,
        height: settings.customHeight,
        units: settings.units
      };
    }

    return {
      width: preset.dimensions[0],
      height: preset.dimensions[1],
      units: preset.units
    };
  }

  return {
    width: settings.customWidth,
    height: settings.customHeight,
    units: settings.units
  };
}

function applyOrientation(
  width: number,
  height: number,
  orientation: ExportOrientation
): [number, number] {
  const landscape = orientation === 'landscape';
  const isLandscape = width >= height;

  if (landscape && !isLandscape) {
    return [height, width];
  }

  if (!landscape && isLandscape) {
    return [height, width];
  }

  return [width, height];
}

export function resolveExportPixelSize(
  settings: SketchExportSettings,
  frameWidth: number,
  frameHeight: number
): ResolvedExportSize {
  if (settings.dimensionMode === 'frame') {
    return {
      pixelWidth: Math.max(1, Math.round(frameWidth)),
      pixelHeight: Math.max(1, Math.round(frameHeight)),
      trimWidth: frameWidth,
      trimHeight: frameHeight,
      bleed: 0,
      units: 'px',
      pixelsPerInch: 72
    };
  }

  const trim = resolveTrimDimensions(settings);
  let [trimWidth, trimHeight] = applyOrientation(trim.width, trim.height, settings.orientation);
  const units = trim.units;
  const bleed = Math.max(0, settings.bleed);
  const width = trimWidth + bleed * 2;
  const height = trimHeight + bleed * 2;
  const ppi = settings.pixelsPerInch;

  return {
    pixelWidth: Math.max(1, Math.round(convertDistance(width, units, 'px', ppi))),
    pixelHeight: Math.max(1, Math.round(convertDistance(height, units, 'px', ppi))),
    trimWidth,
    trimHeight,
    bleed,
    units,
    pixelsPerInch: ppi
  };
}

export function formatExportPixelDimensions(size: ResolvedExportSize): string {
  return `${size.pixelWidth} × ${size.pixelHeight} px`;
}
