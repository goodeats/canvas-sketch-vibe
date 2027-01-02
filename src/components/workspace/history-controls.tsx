import { Redo2, Undo2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';

type IconButtonVariant = ComponentProps<typeof IconButton>['variant'];

export interface HistoryControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Outline matches Lab header density; ghost matches sketch chrome. */
  variant?: IconButtonVariant;
  className?: string;
  undoClassName?: string;
  redoClassName?: string;
  undoShortcut?: string;
  redoShortcut?: string;
  undoAriaKeyshortcuts?: string;
  redoAriaKeyshortcuts?: string;
  /** Keep Lab e2e/`data-lab-*` hooks when rendering inside Lab. */
  labMarkers?: boolean;
}

/**
 * Shared Undo/Redo pair for Lab and the sketch editor headers.
 * Callers own hotkey registration and optional shortcut tooltips.
 */
export function HistoryControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  variant = 'outline',
  className,
  undoClassName,
  redoClassName,
  undoShortcut,
  redoShortcut,
  undoAriaKeyshortcuts,
  redoAriaKeyshortcuts,
  labMarkers = false
}: HistoryControlsProps) {
  return (
    <div className={cn('flex items-center', className)}>
      <IconButton
        type="button"
        variant={variant}
        className={cn('min-h-11 min-w-11 shrink-0', undoClassName)}
        label="Undo"
        tooltip="Undo"
        shortcut={undoShortcut}
        disabled={!canUndo}
        aria-keyshortcuts={undoAriaKeyshortcuts}
        data-history-undo=""
        {...(labMarkers ? { 'data-lab-undo': '' } : {})}
        onClick={onUndo}
      >
        <Undo2 />
      </IconButton>
      <IconButton
        type="button"
        variant={variant}
        className={cn('min-h-11 min-w-11 shrink-0', redoClassName)}
        label="Redo"
        tooltip="Redo"
        shortcut={redoShortcut}
        disabled={!canRedo}
        aria-keyshortcuts={redoAriaKeyshortcuts}
        data-history-redo=""
        {...(labMarkers ? { 'data-lab-redo': '' } : {})}
        onClick={onRedo}
      >
        <Redo2 />
      </IconButton>
    </div>
  );
}
