import { type ReactNode, useEffect, useState } from 'react';

/** Render `children` after mount so SPA pages that fetch `/api` and use Three.js skip SSR. */
export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted ? children : fallback;
}
