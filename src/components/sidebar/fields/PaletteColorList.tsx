import { PlusIcon } from 'lucide-react';
import {
  addPaletteColor,
  removePaletteColor,
  reorderPaletteColor,
  updatePaletteEntry,
  visiblePaletteColors,
  type PaletteColor
} from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PaletteColorRow } from './PaletteColorRow';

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

export function paletteAddColorAction(onPaletteChange: (palette: PaletteColor[]) => void, palette: PaletteColor[]) {
  return () => onPaletteChange(addPaletteColor(palette));
}
