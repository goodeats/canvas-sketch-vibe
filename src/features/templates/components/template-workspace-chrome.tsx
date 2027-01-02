import type { ReactNode } from 'react';
import { SidebarPercentSlider } from '@/components/sidebar';

interface TemplatePreviewPanelProps {
  previewWidthPercent: number;
  onPreviewWidthPercentChange: (value: number) => void;
  children: ReactNode;
}

export function TemplatePreviewPanel({
  previewWidthPercent,
  onPreviewWidthPercentChange,
  children
}: TemplatePreviewPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="hidden shrink-0 lg:block">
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
      {children}
    </div>
  );
}
