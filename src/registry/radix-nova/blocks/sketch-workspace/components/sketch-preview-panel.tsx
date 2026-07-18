import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { PreviewMode } from '@features/preview/hooks/use-preview-mode';
import { SketchPreviewModeTabs } from './sketch-preview-mode-tabs';

interface SketchPreviewPanelProps {
  sketchDescription?: string;
  mode: PreviewMode;
  onModeChange: (mode: PreviewMode) => void;
  focusView: ReactNode;
  boardView: ReactNode;
}

export function SketchPreviewPanel({
  sketchDescription,
  mode,
  onModeChange,
  focusView,
  boardView
}: SketchPreviewPanelProps) {
  const description =
    sketchDescription || 'Use the inspector to shape the live preview and save it back to the repo.';

  return (
    <Card className="flex h-full min-h-0 flex-col border-border/70 bg-card/95">
      <Tabs
        value={mode}
        onValueChange={(value) => onModeChange(value as PreviewMode)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
          <p className="min-w-0 truncate text-xs text-muted-foreground" title={description}>
            {description}
          </p>
          <SketchPreviewModeTabs
            previewMode={mode}
            onPreviewModeChange={onModeChange}
            touchFriendly
          />
        </div>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-3">
          <TabsContent
            value="focus"
            forceMount
            className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
          >
            {focusView}
          </TabsContent>
          <TabsContent value="board" className="flex min-h-0 flex-1 flex-col">
            {boardView}
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
