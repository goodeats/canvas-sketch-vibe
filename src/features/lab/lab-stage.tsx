import { Loader2Icon } from 'lucide-react';
import { type ReactNode, useContext, useState } from 'react';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { AppHeaderActions, AppHeaderTitle, WideControlsContext } from '@/components/layout/app-panels';
import { PreviewLoading } from '@/components/ui/preview-loading';
import { PageTitle } from '@/components/ui/section-header';
import { ShareArt } from '@/features/export/share-art';
import { OnionSkin } from './onion-skin';
import type { FrameNeighbours } from './thread-frames';

export function LabStage({
  title,
  onOpenPiece,
  svg,
  rasterSrc,
  pending,
  error,
  width,
  height,
  action,
  allHidden,
  onionSkin,
  onionSkinToggle,
  rollAction
}: {
  title: string;
  onOpenPiece: () => void;
  svg: string | null;
  /** Server PNG preview used above the inline SVG item ceiling. */
  rasterSrc?: string | null;
  pending?: boolean;
  error: string | null;
  width: number;
  height: number;
  /** Workspace actions beside the title. */
  action?: ReactNode;
  /** Every layer is hidden: show the empty state instead of the last drawing. */
  allHidden?: boolean;
  onionSkin?: FrameNeighbours;
  onionSkinToggle?: ReactNode;
  rollAction?: ReactNode;
}) {
  const wide = useContext(WideControlsContext);
  const previewWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const previewHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const imageSrc = rasterSrc ?? (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const imageFailed = Boolean(imageSrc && failed === imageSrc);
  const showPreview = Boolean(imageSrc) && !imageFailed && !allHidden;

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <AppHeaderTitle>
        <PageTitle>
          <button
            type="button"
            className="hidden min-h-11 max-w-full truncate hover:underline md:block"
            title="Open piece settings"
            onClick={onOpenPiece}
          >
            {title}
          </button>
          <span className="md:hidden">{title}</span>
        </PageTitle>
      </AppHeaderTitle>
      {action ? <AppHeaderActions>{action}</AppHeaderActions> : null}
      <div className={`relative flex min-h-0 min-w-0 flex-1 p-4 md:py-6 ${wide ? 'md:px-2' : 'md:px-6'}`}>
        {!imageSrc && !error && !allHidden ? (
          <div className="relative flex-1">
            <PreviewLoading />
          </div>
        ) : imageSrc && showPreview ? (
          <PanZoomCanvas
            className="max-h-[calc(100svh-var(--app-topbar)-var(--app-tabbar)-5rem)] min-h-0 w-full flex-1 rounded-2xl border border-hairline bg-surface-sunken bg-[radial-gradient(circle,var(--hairline)_1px,transparent_1px)] [background-size:18px_18px]"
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
              data-preview-format={rasterSrc ? 'raster' : 'svg'}
              className="relative overflow-hidden rounded-[2px] bg-background shadow-2xl ring-1 ring-border/60"
              style={{ width: previewWidth, height: previewHeight }}
            >
              <img
                alt={`${title} preview`}
                src={imageSrc}
                onLoad={() => setLoaded(imageSrc)}
                onError={() => setFailed(imageSrc)}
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
              {allHidden ? 'All layers hidden' : imageFailed ? 'Preview unavailable' : error}
            </p>
          </div>
        )}
        {showPreview && !loaded && !error ? <PreviewLoading /> : null}
        {showPreview && error ? (
          <p role="alert" className="absolute bottom-7 left-7 right-7 rounded-md bg-background p-2 text-sm">
            {error}
          </p>
        ) : null}
        {showPreview && onionSkinToggle ? (
          <div className="absolute top-7 left-7 md:top-9 md:left-9">{onionSkinToggle}</div>
        ) : null}

        <div className="absolute top-7 right-7 flex flex-col items-end gap-2 md:top-9 md:right-9">
          <div className="md:hidden">{rollAction}</div>
          {imageSrc && showPreview && !error && !pending ? <ShareArt src={imageSrc} /> : null}
        </div>
        {showPreview && loaded && (pending || loaded !== imageSrc) && !error ? (
          <div
            role="status"
            className="pointer-events-none absolute right-7 bottom-7 flex items-center gap-1.5 rounded-full border border-border/70 bg-background/85 px-2.5 py-1 text-muted-foreground text-xs shadow-sm backdrop-blur md:right-9 md:bottom-9"
          >
            <Loader2Icon aria-hidden="true" className="size-3.5 motion-safe:animate-spin" />
            Updating preview…
          </div>
        ) : null}
      </div>
    </main>
  );
}
