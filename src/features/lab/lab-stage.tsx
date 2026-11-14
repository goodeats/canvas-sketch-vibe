export function LabStage({
  title,
  svg,
  error,
  width,
  height
}: {
  title: string;
  svg: string | null;
  error: string | null;
  width: number;
  height: number;
}) {
  const aspect = width > 0 && height > 0 ? width / height : 1;
  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h1 className="px-4 pt-4 font-semibold text-lg tracking-tight md:px-6">{title}</h1>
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
              {error ?? 'Pick a preset or a stored recipe to start.'}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
