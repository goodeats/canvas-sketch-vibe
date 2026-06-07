import { useEffect, useState } from 'react';

const STORAGE_KEY = 'canvas-sketch-vibe:workspace-subtitle-seen';

function readHasSeenSubtitle(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Subtitle shows on the first visit, then stays hidden on return visits. */
export function useWorkspaceSubtitle(): boolean {
  const [showSubtitle] = useState(() => !readHasSeenSubtitle());

  useEffect(() => {
    if (!showSubtitle) {
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Storage may be unavailable — subtitle still shows this session.
    }
  }, [showSubtitle]);

  return showSubtitle;
}
