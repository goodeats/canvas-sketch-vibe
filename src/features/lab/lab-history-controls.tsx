import { useFormatForAria, useFormatForDisplay } from '@tanstack/react-hotkeys';
import { HistoryControls } from '@/components/workspace/history-controls';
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
    <HistoryControls
      canUndo={canUndo}
      canRedo={canRedo}
      onUndo={onUndo}
      onRedo={onRedo}
      variant="outline"
      labMarkers
      undoShortcut={undoShortcut}
      redoShortcut={redoShortcut}
      undoAriaKeyshortcuts={undoHotkey ? formatForAria(undoHotkey) : undefined}
      redoAriaKeyshortcuts={redoHotkey ? formatForAria(redoHotkey) : undefined}
    />
  );
}
