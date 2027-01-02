import type { PreviewMode } from '@features/preview/hooks/use-preview-mode';
import { APP_BRAND } from '@shared/brand';
import {
  ChevronDownIcon,
  FocusIcon,
  LayoutGridIcon,
  MoreHorizontalIcon,
  PanelsTopLeftIcon,
  SettingsIcon
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { ToolbarExplorationContext } from './toolbar-exploration-fixtures';
import { formatFilename, formatSaveStatus } from './toolbar-exploration-fixtures';

function PreviewModeTabs({
  previewMode,
  onPreviewModeChange,
  className,
  iconOnly = false,
  touchFriendly = false
}: Pick<ToolbarExplorationContext, 'previewMode' | 'onPreviewModeChange'> & {
  className?: string;
  iconOnly?: boolean;
  touchFriendly?: boolean;
}) {
  return (
    <Tabs
      value={previewMode}
      onValueChange={(value) => onPreviewModeChange(value as PreviewMode)}
      className={className}
    >
      <TabsList aria-label="Preview mode">
        <TabsTrigger
          value="focus"
          className={cn(touchFriendly && 'min-h-11 min-w-11 px-3')}
          aria-label={iconOnly ? 'Focus preview' : undefined}
        >
          <FocusIcon data-icon="inline-start" />
          {!iconOnly ? <span>Focus</span> : null}
        </TabsTrigger>
        <TabsTrigger
          value="board"
          className={cn(touchFriendly && 'min-h-11 min-w-11 px-3')}
          aria-label={iconOnly ? 'Board preview' : undefined}
        >
          <LayoutGridIcon data-icon="inline-start" />
          {!iconOnly ? <span>Board</span> : null}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function MetadataOverflow({
  ctx,
  includeDescription = false
}: {
  ctx: ToolbarExplorationContext;
  includeDescription?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Details
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {includeDescription && ctx.sketchDescription ? (
          <>
            <p className="px-2 py-1.5 text-xs text-muted-foreground">{ctx.sketchDescription}</p>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem disabled>{ctx.sceneSummary}</DropdownMenuItem>
        <DropdownMenuItem disabled>{ctx.sketchType}</DropdownMenuItem>
        <DropdownMenuItem disabled>{formatFilename(ctx.selectedSketchId)}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SketchFileMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Sketch
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem>Rename</DropdownMenuItem>
        <DropdownMenuItem>Duplicate</DropdownMenuItem>
        <DropdownMenuItem>
          <SettingsIcon data-icon="inline-start" />
          Metadata & mode
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SaveCluster({
  ctx,
  variant = 'button'
}: {
  ctx: ToolbarExplorationContext;
  variant?: 'button' | 'status';
}) {
  if (variant === 'status') {
    return (
      <div className="flex items-center gap-2">
        <Badge variant={ctx.saveStatus === 'saved' ? 'secondary' : 'outline'}>
          {formatSaveStatus(ctx.saveStatus)}
        </Badge>
        {ctx.saveStatus !== 'saved' ? (
          <Button type="button" size="sm">
            Save
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <Button type="button" size="sm">
      {ctx.saveStatus === 'saving' ? 'Saving…' : 'Save Changes'}
    </Button>
  );
}

function CanvasMock({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-[220px] flex-1 flex-col rounded-lg border border-border/70 bg-card/80">
      {children}
      <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
        Canvas preview
      </div>
    </div>
  );
}

function InspectorMock({ children }: { children?: ReactNode }) {
  return (
    <aside className="w-full max-w-[280px] shrink-0 rounded-lg border border-border/70 bg-card/80 p-3 lg:w-[280px]">
      {children}
      <p className="mt-3 text-xs text-muted-foreground">Layer controls…</p>
    </aside>
  );
}

/** Current shipped layout (baseline for comparison). */
export function ToolbarExplorationBaseline({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-border/50 bg-background/40 px-3 py-2 backdrop-blur sm:gap-x-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger />
        <PanelsTopLeftIcon className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-none">{APP_BRAND}</p>
        </div>
      </div>
      <Separator orientation="vertical" className="hidden h-8 md:block" />
      <div className="flex min-w-0 flex-1 basis-full items-center gap-2 md:min-w-[12rem] md:flex-[1.5] md:basis-auto">
        <p className="min-w-0 truncate text-sm font-medium">{ctx.sketchName}</p>
        <Badge variant="secondary" className="hidden max-w-[14rem] truncate font-normal lg:inline-flex">
          {ctx.sceneSummary}
        </Badge>
      </div>
      <PreviewModeTabs
        previewMode={ctx.previewMode}
        onPreviewModeChange={ctx.onPreviewModeChange}
        className="order-last w-full sm:order-none sm:w-auto md:ml-auto lg:ml-0"
      />
      <div className="flex min-w-0 items-center gap-2 sm:ml-auto">
        <Badge variant="outline" className="hidden truncate sm:inline-flex">
          {ctx.sketchType}
        </Badge>
        <Badge variant="outline" className="max-w-[8rem] truncate sm:max-w-none">
          {formatFilename(ctx.selectedSketchId)}
        </Badge>
        <SaveCluster ctx={ctx} />
        <ModeToggle />
      </div>
    </header>
  );
}

/** WT-001 — single row at lg+, filename in overflow at xl. */
export function ToolbarExplorationWT001({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/50 bg-background/40 px-3 py-2 backdrop-blur lg:flex-nowrap lg:gap-3 lg:px-4">
      <div className="flex min-w-0 items-center gap-2 lg:shrink-0">
        <SidebarTrigger />
        <p className="hidden truncate text-xs font-semibold sm:block">{APP_BRAND}</p>
      </div>
      <Separator orientation="vertical" className="hidden h-8 lg:block" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <p className="min-w-0 truncate text-sm font-medium lg:text-base lg:font-semibold">{ctx.sketchName}</p>
        <span className="hidden truncate text-xs text-muted-foreground md:inline">{ctx.sceneSummary}</span>
      </div>
      <PreviewModeTabs
        previewMode={ctx.previewMode}
        onPreviewModeChange={ctx.onPreviewModeChange}
        className="shrink-0"
      />
      <div className="flex shrink-0 items-center gap-2">
        <Badge variant="outline" className="hidden 2xl:inline-flex">
          {formatFilename(ctx.selectedSketchId)}
        </Badge>
        <div className="xl:hidden">
          <MetadataOverflow ctx={ctx} />
        </div>
        <SaveCluster ctx={ctx} />
        <ModeToggle />
      </div>
    </header>
  );
}

/** WT-002 — view controls on canvas card. */
export function ToolbarExplorationWT002({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="flex flex-col gap-2 p-3">
      <header className="flex items-center gap-2 rounded-lg border border-border/50 bg-background/40 px-3 py-2">
        <SidebarTrigger />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{ctx.sketchName}</p>
          <p className="truncate text-xs text-muted-foreground">{ctx.sceneSummary}</p>
        </div>
        <SaveCluster ctx={ctx} variant="status" />
        <SketchFileMenu />
        <ModeToggle />
      </header>
      <div className="flex gap-3">
        <CanvasMock>
          <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
            <p className="truncate text-xs text-muted-foreground">{ctx.sketchDescription}</p>
            <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
          </div>
        </CanvasMock>
        <InspectorMock />
      </div>
    </div>
  );
}

/** WT-003 — description restored (truncated, one line). */
export function ToolbarExplorationWT003({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-2 border-b border-border/50 bg-background/40 px-3 py-2 lg:px-4">
      <SidebarTrigger />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <p className="truncate text-base font-semibold">{ctx.sketchName}</p>
          <p
            className="hidden truncate text-xs text-muted-foreground md:inline"
            title={ctx.sketchDescription}
          >
            {ctx.sketchDescription}
          </p>
        </div>
      </div>
      <PreviewModeTabs
        previewMode={ctx.previewMode}
        onPreviewModeChange={ctx.onPreviewModeChange}
        className="hidden sm:block"
      />
      <SaveCluster ctx={ctx} />
      <ModeToggle />
    </header>
  );
}

/** WT-004 — compact mobile global bar; views on canvas row. */
export function ToolbarExplorationWT004({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="flex flex-col">
      <header className="flex h-14 items-center gap-2 border-b border-border/50 px-3">
        <SidebarTrigger />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{ctx.sketchName}</p>
        <SaveCluster ctx={ctx} />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="min-h-11 min-w-11"
          aria-label="More options"
        >
          <MoreHorizontalIcon />
        </Button>
        <ModeToggle />
      </header>
      <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
        <MetadataOverflow ctx={ctx} includeDescription />
        <PreviewModeTabs
          previewMode={ctx.previewMode}
          onPreviewModeChange={ctx.onPreviewModeChange}
          iconOnly
          touchFriendly
        />
      </div>
    </div>
  );
}

/** WT-005 — save placement variants shown side by side. */
export function ToolbarExplorationWT005({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="divide-y divide-border/50">
      {(['button', 'status'] as const).map((variant) => (
        <div key={variant} className="flex items-center gap-2 px-3 py-2">
          <Badge variant="outline" className="shrink-0 uppercase">
            {variant}
          </Badge>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{ctx.sketchName}</p>
          <SaveCluster ctx={ctx} variant={variant} />
        </div>
      ))}
      <div className="flex items-center gap-2 px-3 py-2">
        <Badge variant="outline" className="shrink-0 uppercase">
          inspector
        </Badge>
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          Save lives in inspector column only
        </p>
        <Button type="button" size="sm">
          Save Changes
        </Button>
      </div>
    </div>
  );
}

/** WT-006 — no app subtitle in workspace. */
export function ToolbarExplorationWT006({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
      <SidebarTrigger />
      <p className="min-w-0 flex-1 truncate text-base font-semibold">{ctx.sketchName}</p>
      <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
      <SaveCluster ctx={ctx} />
      <ModeToggle />
    </header>
  );
}

/** WT-007 — document hierarchy. */
export function ToolbarExplorationWT007({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-3 border-b border-border/50 px-4 py-2.5">
      <SidebarTrigger />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold tracking-tight">{ctx.sketchName}</p>
        <p className="truncate text-xs text-muted-foreground">{ctx.sceneSummary}</p>
      </div>
      <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
      <SaveCluster ctx={ctx} />
      <ModeToggle />
    </header>
  );
}

/** WT-008 — brand reduced to icon/nav only. */
export function ToolbarExplorationWT008({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
      <SidebarTrigger aria-label="Open sketches" />
      <Separator orientation="vertical" className="h-6" />
      <p className="min-w-0 flex-1 truncate text-base font-semibold">{ctx.sketchName}</p>
      <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
      <SaveCluster ctx={ctx} />
      <ModeToggle />
    </header>
  );
}

/** WT-009 — inspector anchor subheader. */
export function ToolbarExplorationWT009({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="flex gap-3 p-3">
      <div className="min-w-0 flex-1">
        <ToolbarExplorationWT008 ctx={ctx} />
        <CanvasMock />
      </div>
      <InspectorMock>
        <div className="space-y-1 border-b border-border/50 pb-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Inspector</p>
          <p className="truncate text-sm font-medium">{ctx.sketchName}</p>
          <p className="truncate text-xs text-muted-foreground">{formatFilename(ctx.selectedSketchId)}</p>
        </div>
      </InspectorMock>
    </div>
  );
}

/** WT-010 — progressive mobile with Details sheet. */
export function ToolbarExplorationWT010({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="flex flex-col">
      <header className="flex h-14 items-center gap-2 border-b border-border/50 px-3 md:px-4">
        <SidebarTrigger />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold md:text-base">{ctx.sketchName}</p>
          <p className="hidden truncate text-xs text-muted-foreground md:block">{ctx.sceneSummary}</p>
        </div>
        <MetadataOverflow ctx={ctx} includeDescription />
        <div className="hidden md:block">
          <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
        </div>
        <SaveCluster ctx={ctx} variant="status" />
        <ModeToggle />
      </header>
      <div className="flex items-center justify-end border-b border-border/40 px-3 py-2 md:hidden">
        <PreviewModeTabs
          previewMode={ctx.previewMode}
          onPreviewModeChange={ctx.onPreviewModeChange}
          iconOnly
          touchFriendly
        />
      </div>
    </div>
  );
}

/** WT-011 — sketch file menu consolidates settings. */
export function ToolbarExplorationWT011({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
      <SidebarTrigger />
      <p className="min-w-0 flex-1 truncate text-base font-semibold">{ctx.sketchName}</p>
      <PreviewModeTabs
        previewMode={ctx.previewMode}
        onPreviewModeChange={ctx.onPreviewModeChange}
        className="hidden sm:block"
      />
      <SketchFileMenu />
      <SaveCluster ctx={ctx} />
      <ModeToggle />
    </header>
  );
}

/** WT-012 — center status strip (ghost / future). */
export function ToolbarExplorationWT012({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
      <SidebarTrigger />
      <p className="hidden min-w-0 truncate text-sm font-semibold sm:block sm:max-w-[12rem]">
        {ctx.sketchName}
      </p>
      <div className="hidden flex-1 justify-center lg:flex">
        <div className="flex items-center gap-1 rounded-full border border-dashed border-border/60 px-3 py-1 text-xs text-muted-foreground">
          <span>100%</span>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <span>Undo</span>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <span>Export</span>
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <PreviewModeTabs previewMode={ctx.previewMode} onPreviewModeChange={ctx.onPreviewModeChange} />
        <SaveCluster ctx={ctx} />
        <ModeToggle />
      </div>
    </header>
  );
}

/** WT-013 — touch-friendly preview tabs. */
export function ToolbarExplorationWT013({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <header className="flex flex-col gap-2 border-b border-border/50 px-3 py-3 sm:flex-row sm:items-center">
      <p className="truncate text-base font-semibold">{ctx.sketchName}</p>
      <PreviewModeTabs
        previewMode={ctx.previewMode}
        onPreviewModeChange={ctx.onPreviewModeChange}
        className="w-full sm:ml-auto sm:w-auto"
        iconOnly
        touchFriendly
      />
    </header>
  );
}

/** WT-014 — combined recommended direction (rev 1). */
export function ToolbarExplorationWT014({ ctx }: { ctx: ToolbarExplorationContext }) {
  return (
    <div className="flex flex-col gap-1.5 p-3">
      <header className="flex h-12 items-center gap-2 rounded-lg border border-border/50 bg-background/40 px-3">
        <SidebarTrigger aria-label="Open sketches" />
        <Separator orientation="vertical" className="hidden h-6 sm:block" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{ctx.sketchName}</p>
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <SaveCluster ctx={ctx} variant="status" />
          <SketchFileMenu />
        </div>
        <MetadataOverflow ctx={ctx} includeDescription />
        <ModeToggle />
      </header>
      <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-3">
        <CanvasMock>
          <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
            <p className="min-w-0 truncate text-xs text-muted-foreground" title={ctx.sketchDescription}>
              {ctx.sketchDescription}
            </p>
            <PreviewModeTabs
              previewMode={ctx.previewMode}
              onPreviewModeChange={ctx.onPreviewModeChange}
              touchFriendly
            />
          </div>
        </CanvasMock>
        <InspectorMock>
          <div className="space-y-0.5 border-b border-border/50 pb-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Inspector</p>
            <p className="truncate text-xs text-muted-foreground">{formatFilename(ctx.selectedSketchId)}</p>
            <p className="truncate text-xs text-muted-foreground">{ctx.sceneSummary}</p>
          </div>
          <div className="mt-2 flex gap-2 md:hidden">
            <SaveCluster ctx={ctx} />
            <SketchFileMenu />
          </div>
        </InspectorMock>
      </div>
    </div>
  );
}
