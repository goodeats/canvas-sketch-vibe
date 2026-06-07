import type { ReactNode } from 'react';
import { FocusIcon, LayoutGridIcon } from 'lucide-react';
import type { SketchDocument } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PreviewMode } from '@features/preview/hooks/usePreviewMode';

interface SketchPreviewPanelProps {
  sketch: SketchDocument;
  selectedSketchId?: string;
  mode: PreviewMode;
  onModeChange: (mode: PreviewMode) => void;
  focusView: ReactNode;
  boardView: ReactNode;
}

export function SketchPreviewPanel({
  sketch,
  selectedSketchId,
  mode,
  onModeChange,
  focusView,
  boardView
}: SketchPreviewPanelProps) {
  return (
    <Card className="flex h-full min-h-0 flex-col border-border/70 bg-card/95">
      <Tabs
        value={mode}
        onValueChange={(value) => onModeChange(value as PreviewMode)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <CardHeader className="shrink-0 gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <CardTitle>{sketch.name || 'Untitled Sketch'}</CardTitle>
              <CardDescription>
                {sketch.description || 'Use the inspector to shape the live preview and save it back to the repo.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TabsList aria-label="Preview mode">
                <TabsTrigger value="focus">
                  <FocusIcon data-icon="inline-start" />
                  Focus
                </TabsTrigger>
                <TabsTrigger value="board">
                  <LayoutGridIcon data-icon="inline-start" />
                  Board
                </TabsTrigger>
              </TabsList>
              <Badge variant="outline">{sketch.type}</Badge>
              <Badge variant="outline">{selectedSketchId ? `${selectedSketchId}.json` : 'Unsaved sketch'}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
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
