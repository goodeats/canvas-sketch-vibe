import {
  addPaletteColor,
  movePaletteColor,
  type PaletteColor,
  removePaletteColor,
  reorderPaletteColor,
  updatePaletteEntry,
  visiblePaletteColors
} from '@shared/sketch';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PaletteColorRow } from './palette-color-row';

export interface PaletteColorListProps {
  palette: PaletteColor[];
  onPaletteChange: (palette: PaletteColor[]) => void;
  className?: string;
}

export function PaletteHeaderAddButton({
  onClick,
  label = 'Add palette color'
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="size-6 text-muted-foreground hover:text-foreground"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <PlusIcon className="size-3.5" />
    </Button>
  );
}

export function PaletteColorList({ palette, onPaletteChange, className }: PaletteColorListProps) {
  const visibleCount = visiblePaletteColors(palette).length;
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const handleDropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    const fromIndex = palette.findIndex((entry) => entry.id === draggingId);
    const toIndex = palette.findIndex((entry) => entry.id === targetId);
    if (fromIndex < 0 || toIndex < 0) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    onPaletteChange(movePaletteColor(palette, fromIndex, toIndex));
    setDraggingId(null);
    setDropTargetId(null);
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      <p className="px-0.5 text-[11px] text-muted-foreground tabular-nums">
        {visibleCount} of {palette.length} visible
      </p>
      {palette.map((entry, index) => (
        <PaletteColorRow
          key={entry.id}
          entry={entry}
          index={index}
          canRemove={palette.length > 1}
          canMoveUp={index > 0}
          canMoveDown={index < palette.length - 1}
          isDragging={draggingId === entry.id}
          isDropTarget={dropTargetId === entry.id && draggingId !== entry.id}
          onDragStart={() => setDraggingId(entry.id)}
          onDragEnd={() => {
            setDraggingId(null);
            setDropTargetId(null);
          }}
          onDragOver={() => {
            if (draggingId && draggingId !== entry.id) {
              setDropTargetId(entry.id);
            }
          }}
          onDrop={() => handleDropOn(entry.id)}
          onColorChange={(color) => onPaletteChange(updatePaletteEntry(palette, entry.id, { color }))}
          onVisibleChange={(visible) => onPaletteChange(updatePaletteEntry(palette, entry.id, { visible }))}
          onMoveUp={() => onPaletteChange(reorderPaletteColor(palette, index, -1))}
          onMoveDown={() => onPaletteChange(reorderPaletteColor(palette, index, 1))}
          onRemove={() => onPaletteChange(removePaletteColor(palette, entry.id))}
        />
      ))}
    </div>
  );
}

export function paletteAddColorAction(
  onPaletteChange: (palette: PaletteColor[]) => void,
  palette: PaletteColor[]
) {
  return () => onPaletteChange(addPaletteColor(palette));
}
