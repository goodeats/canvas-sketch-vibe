import { useEffect, useState } from 'react';

const STORAGE_KEY = 'canvas-sketch-vibe:workspace-subtitle-seen';

function readHasSeenSubtitle(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Subtitle shows on the first visit, then stays hidden on return visits.
 * SSR and the first client paint hide it; after mount we reveal it only when
 * localStorage has not marked it as seen — avoids a hydration mismatch.
 */
export function useWorkspaceSubtitle(): boolean {
  const [showSubtitle, setShowSubtitle] = useState(false);

  useEffect(() => {
    if (readHasSeenSubtitle()) {
      return;
    }
    setShowSubtitle(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Storage may be unavailable — subtitle still shows this session.
    }
  }, []);

  return showSubtitle;
}
