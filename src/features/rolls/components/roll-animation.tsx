import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export function useRollAnimation(id?: string, shared = false) {
  const path = id
    ? shared
      ? `/s/${encodeURIComponent(id)}/animation`
      : `/api/mcp/animation/${encodeURIComponent(id)}`
    : null;
  const [animation, setAnimation] = useState<{ path: string; url: string; playing: boolean }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function pause() {
      if (motion.matches) setAnimation((current) => current && { ...current, playing: false });
    }
    motion.addEventListener('change', pause);
    fetch(path, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (!controller.signal.aborted && result?.id)
          setAnimation({
            path,
            url: `/api/mcp/artifacts/${encodeURIComponent(result.id)}.gif`,
            playing: !motion.matches
          });
      })
      .catch(() => {
        /* Keep the stored still when animation metadata is unavailable. */
      });
    return () => {
      controller.abort();
      motion.removeEventListener('change', pause);
      setAnimation(undefined);
    };
  }, [path]);
  if (!animation || animation.path !== path) return {};
  return {
    src: animation.playing ? animation.url : undefined,
    control: (
      <Button
        type="button"
        variant="outline"
        className="min-h-11 self-center"
        onClick={() => setAnimation({ ...animation, playing: !animation.playing })}
      >
        {animation.playing ? 'Pause animation' : 'Play animation'}
      </Button>
    )
  };
}
