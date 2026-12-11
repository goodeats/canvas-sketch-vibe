import type { LabIssue } from '@shared/rolls/lab';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { LayerDraft, RecipeDraft } from '../lab-draft';
import { MAX_LAYERS } from '../lab-layers';
import { LayerRow } from './layer-row';

export function LayerList({
  recipe,
  layerKeys,
  hidden,
  engineVersion,
  recipeName,
  issues,
  onLayerChange,
  onToggleHidden,
  onDuplicate,
  onMove,
  onDelete,
  onAdd
}: {
  recipe: RecipeDraft;
  layerKeys: string[];
  hidden: boolean[];
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  onLayerChange: (index: number, layer: LayerDraft) => void;
  onToggleHidden: (index: number) => void;
  onDuplicate: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onDelete: (index: number) => void;
  onAdd: () => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);

  function resetDrag() {
    setDragging(null);
    setDropTarget(null);
  }

  function dropAt(index: number) {
    if (dragging !== null && dragging !== index) onMove(dragging, index);
    resetDrag();
  }

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Layers">
      {recipe.layers.map((layer, index) => (
        <LayerRow
          key={layerKeys[index] ?? `layer-${index}`}
          layer={layer}
          index={index}
          count={recipe.layers.length}
          engineVersion={engineVersion}
          recipeName={recipeName}
          issues={issues}
          hidden={hidden[index] === true}
          dragging={dragging === index}
          dropTarget={dropTarget === index && dragging !== null && dragging !== index}
          dragActive={dragging !== null}
          onChange={(next) => onLayerChange(index, next)}
          onToggleHidden={() => onToggleHidden(index)}
          onDuplicate={() => onDuplicate(index)}
          onMoveUp={() => onMove(index, index - 1)}
          onMoveDown={() => onMove(index, index + 1)}
          onDelete={() => onDelete(index)}
          onDragStart={() => setDragging(index)}
          onDragEnd={resetDrag}
          onDragOver={() => {
            if (dragging !== null && dragging !== index) setDropTarget(index);
          }}
          onDrop={() => dropAt(index)}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        disabled={recipe.layers.length >= MAX_LAYERS}
        onClick={onAdd}
      >
        <Plus />
        Add layer
      </Button>
    </section>
  );
}
