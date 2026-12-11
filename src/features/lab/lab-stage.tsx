import type { ReactNode } from 'react';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { AppHeaderActions, AppHeaderTitle } from '@/components/layout/app-panels';
import { OnionSkin } from './onion-skin';
import type { FrameNeighbours } from './thread-frames';

export function LabStage({
  title,
  svg,
  error,
  width,
  height,
  action,
  allHidden,
  onionSkin,
  onionSkinToggle
}: {
  title: string;
  svg: string | null;
  error: string | null;
  width: number;
  height: number;
  /** Optional thread-playback entry, placed beside the title. */
  action?: ReactNode;
  /** Every layer is hidden: show the empty state instead of the last drawing. */
  allHidden?: boolean;
  onionSkin?: FrameNeighbours;
  onionSkinToggle?: ReactNode;
}) {
  const previewWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const previewHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const showPreview = Boolean(svg) && !allHidden;

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <AppHeaderTitle>
        <h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">{title}</h1>
      </AppHeaderTitle>
      {action ? <AppHeaderActions>{action}</AppHeaderActions> : null}
      <div className="relative flex min-h-0 min-w-0 flex-1 p-4 md:p-6">
        {svg && !allHidden ? (
          <PanZoomCanvas
            className="max-h-[calc(100svh-var(--app-topbar)-var(--app-tabbar)-7.5rem)] min-h-0 w-full flex-1 rounded-2xl border border-border/70 bg-muted/20 bg-[radial-gradient(circle,var(--color-border)_1px,transparent_1px)] [background-size:20px_20px]"
            contentPadding={96}
            label="Lab preview canvas"
            controlsLabel="Lab zoom controls"
            fitKey={`${previewWidth}x${previewHeight}`}
            minScale={0.05}
            maxScale={8}
            limitToBounds={false}
          >
            <div
              data-lab-preview
              className="relative overflow-hidden rounded-[2px] bg-background shadow-2xl ring-1 ring-border/60"
              style={{ width: previewWidth, height: previewHeight }}
            >
              <img
                alt={`${title} preview`}
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
                width={previewWidth}
                height={previewHeight}
                className="block size-full"
              />
              {onionSkin ? <OnionSkin neighbours={onionSkin} /> : null}
            </div>
          </PanZoomCanvas>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-border/70 border-dashed bg-muted/10 p-6">
            <p className="max-w-sm text-center text-muted-foreground text-sm">
              {allHidden ? 'All layers hidden' : (error ?? 'Start blank or choose a preset to begin.')}
            </p>
          </div>
        )}
        {showPreview && onionSkinToggle ? (
          <div className="absolute top-7 left-7 md:top-9 md:left-9">{onionSkinToggle}</div>
        ) : null}
      </div>
    </main>
  );
}
