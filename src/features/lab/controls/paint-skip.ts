import { engineVersionAtLeast } from '@canvas-sketch-vibe/triangle-core';
import { type LayerDraft, setFillBasis, setStrokeBasis } from '../lab-draft';

export type Paint = { basis: string; skip?: boolean; skipWeight?: number | string };

export function supportsSkip(basis: string) {
  return basis === 'palette-random' || basis === 'palette-loop' || basis === 'palette-loop-reverse';
}

export function canIncludeSkip(version?: string) {
  return !!version && engineVersionAtLeast(version, '2.18.0');
}

export function setSkip(paint: Paint, enabled: boolean) {
  if (enabled && supportsSkip(paint.basis)) paint.skip = true;
  else delete paint.skip;
  if (!paint.skip || paint.basis !== 'palette-random') delete paint.skipWeight;
}

export function changePaintBasis(
  layer: LayerDraft,
  kind: 'fill' | 'stroke',
  basis: string,
  version?: string
) {
  const previous: Paint | undefined = layer.designs[kind];
  if (previous?.basis === basis) return;
  if (kind === 'fill') setFillBasis(layer, basis);
  else setStrokeBasis(layer, basis);
  const paint = layer.designs[kind];
  if (paint && previous?.skip && canIncludeSkip(version)) setSkip(paint, true);
}
