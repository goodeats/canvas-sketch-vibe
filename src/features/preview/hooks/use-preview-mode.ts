import { useCallback, useEffect, useState } from 'react';

export type PreviewMode = 'focus' | 'board';

const STORAGE_KEY = 'canvas-sketch-vibe:preview-mode';
const DEFAULT_MODE: PreviewMode = 'focus';

function readStoredMode(): PreviewMode {
  if (typeof window === 'undefined') {
    return DEFAULT_MODE;
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'focus' || stored === 'board' ? stored : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

export function usePreviewMode(): [PreviewMode, (mode: PreviewMode) => void] {
  const [mode, setModeState] = useState<PreviewMode>(readStoredMode);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Storage may be unavailable (private mode, quota) — fail silently.
    }
  }, [mode]);

  const setMode = useCallback((next: PreviewMode) => {
    setModeState(next);
  }, []);

  return [mode, setMode];
}
