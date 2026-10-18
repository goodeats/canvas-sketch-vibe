import {
  type FillBasis,
  fillBases,
  type ImageFit,
  imageFits,
  type LayoutStyle,
  type LineBasis,
  type LineFormat,
  layoutStyles,
  lineBases,
  lineFormats,
  type PlacementMode,
  placementModes,
  type RotateBasis,
  rotateBases,
  type SizeBasis,
  type SizeFormat,
  type StrokeBasis,
  sizeBases,
  sizeFormats,
  strokeBases
} from '@shared/sketch';
import type { SidebarSelectOption, SidebarSelectOptionGroup } from '../fields/sidebar-select-field';

export const FILL_BASIS_OPTIONS: SidebarSelectOption<FillBasis>[] = (
  Object.entries(fillBases) as [FillBasis, string][]
).map(([value, label]) => ({ value, label }));

export const STROKE_BASIS_OPTIONS: SidebarSelectOption<StrokeBasis>[] = (
  Object.entries(strokeBases) as [StrokeBasis, string][]
).map(([value, label]) => ({ value, label }));

export const IMAGE_FIT_OPTIONS: SidebarSelectOption<ImageFit>[] = (
  Object.entries(imageFits) as [ImageFit, string][]
).map(([value, label]) => ({ value, label }));

export function fillBasisOptionsForLayer(hasSourceImage: boolean): SidebarSelectOption<FillBasis>[] {
  return FILL_BASIS_OPTIONS.filter((option) => option.value !== 'pixel' || hasSourceImage);
}

export function strokeBasisOptionsForLayer(hasSourceImage: boolean): SidebarSelectOption<StrokeBasis>[] {
  return STROKE_BASIS_OPTIONS.filter((option) => option.value !== 'pixel' || hasSourceImage);
}

export const SIZE_FORMAT_OPTIONS: SidebarSelectOption<SizeFormat>[] = (
  Object.entries(sizeFormats) as [SizeFormat, string][]
).map(([value, label]) => ({ value, label }));

export const SIZE_BASIS_OPTIONS: SidebarSelectOption<SizeBasis>[] = (
  Object.entries(sizeBases) as [SizeBasis, string][]
).map(([value, label]) => ({ value, label }));

export const LINE_FORMAT_OPTIONS: SidebarSelectOption<LineFormat>[] = (
  Object.entries(lineFormats) as [LineFormat, string][]
).map(([value, label]) => ({ value, label }));

export const LINE_BASIS_OPTIONS: SidebarSelectOption<LineBasis>[] = (
  Object.entries(lineBases) as [LineBasis, string][]
).map(([value, label]) => ({ value, label }));

export const LAYOUT_STYLE_OPTIONS: SidebarSelectOption<LayoutStyle>[] = (
  Object.entries(layoutStyles) as [LayoutStyle, string][]
).map(([value, label]) => ({ value, label }));

export const PLACEMENT_MODE_OPTIONS: SidebarSelectOption<PlacementMode>[] = (
  Object.entries(placementModes) as [PlacementMode, string][]
).map(([value, label]) => ({ value, label }));

export const ROTATE_BASIS_GROUPS: SidebarSelectOptionGroup<RotateBasis>[] = [
  {
    label: 'Angle',
    options: [
      { value: 'defined', label: rotateBases.defined },
      { value: 'random', label: rotateBases.random }
    ]
  },
  {
    label: 'Compass',
    options: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((value) => ({
      value: value as RotateBasis,
      label: rotateBases[value as RotateBasis]
    }))
  },
  {
    label: 'Rotation list',
    options: [
      { value: 'visibleRandom', label: rotateBases.visibleRandom },
      { value: 'visibleLoop', label: rotateBases.visibleLoop },
      { value: 'visibleLoopReverse', label: rotateBases.visibleLoopReverse }
    ]
  }
];
