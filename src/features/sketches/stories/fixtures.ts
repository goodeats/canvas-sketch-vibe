import { buildSketchDraft } from '@shared/sketch';
import type { SketchListItem } from '@shared/sketch';

function toListItem(
  overrides: Partial<SketchListItem> & Pick<SketchListItem, 'id' | 'name' | 'category' | 'updatedAt'>
): SketchListItem {
  const draft = buildSketchDraft(overrides.type, { sketchCount: 1 });
  return {
    id: overrides.id,
    name: overrides.name,
    description: overrides.description ?? draft.description,
    type: overrides.type ?? draft.type,
    editorMode: overrides.editorMode ?? draft.editorMode,
    script: overrides.script ?? draft.script,
    params: overrides.params ?? draft.params,
    layers: overrides.layers ?? draft.layers,
    activeLayerId: overrides.activeLayerId ?? draft.activeLayerId,
    export: overrides.export ?? draft.export,
    createdAt: overrides.createdAt ?? overrides.updatedAt,
    updatedAt: overrides.updatedAt,
    category: overrides.category
  };
}

export const mockStarterSketch: SketchListItem = toListItem({
  id: 'triangle-field-v1',
  name: 'Triangle Field V1',
  description: 'A first pass with crisp, flat-shaded triangles distributed across the viewport.',
  type: 'triangleField',
  category: 'example',
  updatedAt: '2026-03-14T12:00:00.000Z'
});

export const mockUserSketch: SketchListItem = toListItem({
  id: 'sketch-2025-06-01',
  name: 'Sketch 2025-06-01 #2',
  description: 'Experimenting with palette loops and denser scatter.',
  type: 'layeredTriangleField',
  editorMode: 'script',
  category: 'user',
  updatedAt: '2026-06-01T18:30:00.000Z'
});

export const mockUserSketchNoDescription: SketchListItem = toListItem({
  id: 'sketch-draft',
  name: 'Untitled draft',
  description: '',
  type: 'burstTriangleField',
  category: 'user',
  updatedAt: '2026-05-28T09:15:00.000Z'
});

export const mockSidebarSketches: SketchListItem[] = [
  mockUserSketch,
  mockUserSketchNoDescription,
  mockStarterSketch,
  toListItem({
    id: 'bands-triangle-field',
    name: 'Bands Triangle Field',
    description: '',
    type: 'bandsTriangleField',
    editorMode: 'json',
    category: 'example',
    updatedAt: '2026-03-10T08:00:00.000Z'
  })
];
