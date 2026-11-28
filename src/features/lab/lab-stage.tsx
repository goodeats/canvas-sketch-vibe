import type { ReactNode } from 'react';

export function LabStage({
  title,
  svg,
  error,
  width,
  height,
  action
}: {
  title: string;
  svg: string | null;
  error: string | null;
  width: number;
  height: number;
  /** Optional thread-playback entry, placed beside the title. */
  action?: ReactNode;
}) {
  const aspect = width > 0 && height > 0 ? width / height : 1;
  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 md:px-6">
        <h1 className="min-w-0 font-semibold text-lg tracking-tight">{title}</h1>
        {action}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden p-4 md:p-6">
        <div
          data-lab-preview
          className="flex max-h-[calc(100svh-var(--app-topbar)-var(--app-tabbar)-4rem)] w-full max-w-full items-center justify-center lg:max-h-[calc(100svh-var(--app-topbar)-2.5rem)]"
        >
          {svg ? (
            <img
              alt={`${title} preview`}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
              className="h-auto max-h-[calc(100svh-var(--app-topbar)-var(--app-tabbar)-4rem)] w-auto max-w-full lg:max-h-[calc(100svh-var(--app-topbar)-2.5rem)]"
              style={{ aspectRatio: String(aspect) }}
            />
          ) : (
            <p className="max-w-sm text-center text-muted-foreground text-sm">
              {error ?? 'Start blank or choose a preset to begin.'}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
