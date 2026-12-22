import { useFormatForAria, useFormatForDisplay } from '@tanstack/react-hotkeys';
import { Redo2, Undo2 } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { appHotkeys } from './lab-hotkeys';

/** Header Undo/Redo (≥44px) with platform-correct shortcut hints (PAT-303). */
export function LabHistoryControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const formatForDisplay = useFormatForDisplay();
  const formatForAria = useFormatForAria();
  const undoHotkey = appHotkeys['lab.undo'].hotkey;
  const redoHotkey = appHotkeys['lab.redo'].hotkey;
  const undoShortcut = undoHotkey ? String(formatForDisplay(undoHotkey)) : undefined;
  const redoShortcut = redoHotkey ? String(formatForDisplay(redoHotkey)) : undefined;

  return (
    <>
      <IconButton
        type="button"
        variant="outline"
        className="min-h-11 min-w-11 shrink-0"
        label="Undo"
        tooltip="Undo"
        shortcut={undoShortcut}
        disabled={!canUndo}
        aria-keyshortcuts={undoHotkey ? formatForAria(undoHotkey) : undefined}
        data-lab-undo=""
        onClick={onUndo}
      >
        <Undo2 />
      </IconButton>
      <IconButton
        type="button"
        variant="outline"
        className="min-h-11 min-w-11 shrink-0"
        label="Redo"
        tooltip="Redo"
        shortcut={redoShortcut}
        disabled={!canRedo}
        aria-keyshortcuts={redoHotkey ? formatForAria(redoHotkey) : undefined}
        data-lab-redo=""
        onClick={onRedo}
      >
        <Redo2 />
      </IconButton>
    </>
  );
}
