import type { ReactNode } from 'react';
import type { TemplateLayer, TemplateScalarFieldEntry } from '@shared/templates';
import {
  addTemplateFieldEntry,
  listTemplateFieldEntries,
  removeTemplateFieldEntry,
  reorderTemplateFieldEntries,
  updateTemplateFieldEntry,
  type TemplateScalarFieldKey
} from '@shared/templates';
import { DesignRowChrome, ListDesignPanel, ListDesignPanelAddButton } from '@/components/sidebar';

export interface TemplateFieldListPanelProps {
  title: string;
  field: TemplateScalarFieldKey;
  layer: TemplateLayer;
  onLayerChange: (layer: TemplateLayer) => void;
  footer?: ReactNode;
  addLabel?: string;
  renderPrimary: (
    entry: TemplateScalarFieldEntry,
    onValueChange: (value: number) => void
  ) => ReactNode;
  renderPopover: (entry: TemplateScalarFieldEntry, index: number) => ReactNode;
}

export function TemplateFieldListPanel({
  title,
  field,
  layer,
  onLayerChange,
  footer,
  addLabel,
  renderPrimary,
  renderPopover
}: TemplateFieldListPanelProps) {
  const entries = listTemplateFieldEntries(layer, field);
  const rowCount = entries.length;

  const updateEntry = (entryId: string, patch: Partial<Pick<TemplateScalarFieldEntry, 'value' | 'visible'>>) => {
    onLayerChange(updateTemplateFieldEntry(layer, field, entryId, patch));
  };

  return (
    <ListDesignPanel
      title={title}
      headerActions={(
        <ListDesignPanelAddButton
          label={addLabel ?? `Add ${title.toLowerCase()} variant`}
          onClick={() => onLayerChange(addTemplateFieldEntry(layer, field))}
        />
      )}
      footer={footer}
    >
      <div className="space-y-0.5">
        {entries.map((entry, index) => (
          <DesignRowChrome
            key={entry.id}
            context={{
              rowCount,
              row: entry,
              canMoveUp: index > 0,
              canMoveDown: index < rowCount - 1,
              onMoveUp: () => onLayerChange(reorderTemplateFieldEntries(layer, field, index, -1)),
              onMoveDown: () => onLayerChange(reorderTemplateFieldEntries(layer, field, index, 1)),
              onVisibleChange: (visible) => updateEntry(entry.id, { visible }),
              onDelete: () => onLayerChange(removeTemplateFieldEntry(layer, field, entry.id)),
              canDelete: rowCount > 1
            }}
            primary={renderPrimary(entry, (value) => updateEntry(entry.id, { value }))}
            popover={renderPopover(entry, index)}
          />
        ))}
      </div>
    </ListDesignPanel>
  );
}
