import {
  DEFAULT_EXPORT_SHEET_PRESET,
  EXPORT_PRESET_STORAGE_KEY,
  type ExportSheetPreset,
  readStoredExportPreset
} from '@shared/rolls/feed';
import { useEffect, useState } from 'react';

export function loadExportPreset(): ExportSheetPreset {
  if (typeof window === 'undefined') return { ...DEFAULT_EXPORT_SHEET_PRESET };
  return readStoredExportPreset(window.localStorage.getItem(EXPORT_PRESET_STORAGE_KEY));
}

export function saveExportPreset(preset: ExportSheetPreset) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(EXPORT_PRESET_STORAGE_KEY, JSON.stringify(preset));
}

export function useExportPreset() {
  const [preset, setPresetState] = useState<ExportSheetPreset>(() => loadExportPreset());

  useEffect(() => {
    setPresetState(loadExportPreset());
  }, []);

  function setPreset(next: ExportSheetPreset | ((current: ExportSheetPreset) => ExportSheetPreset)) {
    setPresetState((current) => {
      const value = typeof next === 'function' ? next(current) : next;
      saveExportPreset(value);
      return value;
    });
  }

  return [preset, setPreset] as const;
}
