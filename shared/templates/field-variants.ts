import type { TemplateLayer, TemplateLayerFieldRows, TemplateScalarFieldEntry } from './types.js';

export type TemplateScalarFieldKey = keyof Pick<TemplateLayer, 'size' | 'sides' | 'inset' | 'rotationDeg'>;

let templateFieldEntryCounter = 0;

export function createTemplateFieldEntryId(prefix: string): string {
  templateFieldEntryCounter += 1;
  return `${prefix}-${Date.now()}-${templateFieldEntryCounter}`;
}

export function listTemplateFieldEntries(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey
): TemplateScalarFieldEntry[] {
  const rows = layer.fieldRows?.[field];
  if (rows && rows.length > 0) {
    return rows.map((entry) => ({ ...entry }));
  }

  // Stable across renders, so the input keeps its focus and server markup matches the client.
  return [{ id: `${layer.id}-${field}`, value: layer[field], visible: true }];
}

function resolveScalarFromEntries(entries: TemplateScalarFieldEntry[], fallback: number): number {
  const active = entries.find((entry) => entry.visible) ?? entries[0];
  return active?.value ?? fallback;
}

export function applyTemplateFieldEntries(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey,
  entries: TemplateScalarFieldEntry[]
): TemplateLayer {
  const nextEntries = entries.length > 0 ? entries : listTemplateFieldEntries(layer, field);
  const value = resolveScalarFromEntries(nextEntries, layer[field]);
  const fieldRows: TemplateLayerFieldRows = { ...layer.fieldRows, [field]: nextEntries };

  return {
    ...layer,
    fieldRows,
    [field]: value
  };
}

export function addTemplateFieldEntry(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey,
  value = layer[field]
): TemplateLayer {
  const entries = listTemplateFieldEntries(layer, field);
  return applyTemplateFieldEntries(layer, field, [
    ...entries,
    { id: createTemplateFieldEntryId(field), value, visible: true }
  ]);
}

export function removeTemplateFieldEntry(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey,
  entryId: string
): TemplateLayer {
  const entries = listTemplateFieldEntries(layer, field).filter((entry) => entry.id !== entryId);
  if (entries.length === 0) {
    return layer;
  }

  return applyTemplateFieldEntries(layer, field, entries);
}

export function reorderTemplateFieldEntries(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey,
  fromIndex: number,
  direction: -1 | 1
): TemplateLayer {
  const entries = listTemplateFieldEntries(layer, field);
  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= entries.length) {
    return layer;
  }

  const next = [...entries];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return applyTemplateFieldEntries(layer, field, next);
}

export function updateTemplateFieldEntry(
  layer: TemplateLayer,
  field: TemplateScalarFieldKey,
  entryId: string,
  patch: Partial<Pick<TemplateScalarFieldEntry, 'value' | 'visible'>>
): TemplateLayer {
  const entries = listTemplateFieldEntries(layer, field).map((entry) =>
    entry.id === entryId ? { ...entry, ...patch } : entry
  );

  return applyTemplateFieldEntries(layer, field, entries);
}
