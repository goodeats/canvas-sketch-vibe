import type { ReactNode } from 'react';
import type { SketchDocument } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface SketchPreviewPanelProps {
  sketch: SketchDocument;
  selectedSketchId?: string;
  children: ReactNode;
}

export function SketchPreviewPanel({
  sketch,
  selectedSketchId,
  children
}: SketchPreviewPanelProps) {
  return (
    <Card className="min-h-[calc(100svh-2rem)] border-border/70 bg-card/95">
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <CardTitle>{sketch.name || 'Untitled Sketch'}</CardTitle>
            <CardDescription>
              {sketch.description || 'Use the inspector to shape the live preview and save it back to the repo.'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{sketch.type}</Badge>
            <Badge variant="outline">{selectedSketchId ? `${selectedSketchId}.json` : 'Unsaved sketch'}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex h-full flex-col">
        {children}
      </CardContent>
    </Card>
  );
}
