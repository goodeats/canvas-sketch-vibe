import type { PreviewMode } from '@features/preview/hooks/use-preview-mode';
import { FocusIcon, LayoutGridIcon } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

interface SketchPreviewModeTabsProps {
  previewMode: PreviewMode;
  onPreviewModeChange: (mode: PreviewMode) => void;
  className?: string;
  iconOnly?: boolean;
  touchFriendly?: boolean;
}

export function SketchPreviewModeTabs({
  previewMode,
  onPreviewModeChange,
  className,
  iconOnly = false,
  touchFriendly = false
}: SketchPreviewModeTabsProps) {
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
