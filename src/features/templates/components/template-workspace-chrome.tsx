import type { ReactNode } from 'react';
import { SidebarPercentSlider } from '@/components/sidebar';
import { Card, CardContent } from '@/components/ui/card';

interface TemplateInspectorHeaderProps {
  summary: string;
  exampleName?: string;
}

export function TemplateInspectorHeader({ summary, exampleName }: TemplateInspectorHeaderProps) {
  return (
    <div className="space-y-3 border-b border-border/50 pb-3">
      <div className="space-y-0.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Generate</p>
        {exampleName ? (
          <p className="truncate text-xs text-muted-foreground">{exampleName}</p>
        ) : null}
        <p className="truncate text-xs text-muted-foreground" title={summary}>
          {summary}
        </p>
      </div>
    </div>
  );
}

interface TemplatePreviewPanelProps {
  description: string;
  previewWidthPercent: number;
  onPreviewWidthPercentChange: (value: number) => void;
  children: ReactNode;
}

export function TemplatePreviewPanel({
  description,
  previewWidthPercent,
  onPreviewWidthPercentChange,
  children
}: TemplatePreviewPanelProps) {
  return (
    <Card className="flex h-full min-h-0 flex-col border-border/70 bg-card/95">
      <div className="shrink-0 space-y-2 border-b border-border/50 px-3 py-2">
        <p className="truncate text-xs text-muted-foreground" title={description}>
          {description}
        </p>
        <SidebarPercentSlider
          id="template-preview-width"
          label="Preview width"
          value={previewWidthPercent}
          onValueChange={onPreviewWidthPercentChange}
          min={35}
          max={75}
          step={1}
        />
      </div>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
        {children}
        <p className="shrink-0 text-center text-xs text-muted-foreground tabular-nums">
          Preview column {previewWidthPercent}%
        </p>
      </CardContent>
    </Card>
  );
}
