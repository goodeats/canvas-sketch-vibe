import { sketchAssetUrl, type LayerSourceImage } from '@shared/sketch';
import {
  DesignRowPopover,
  DesignVariantFieldGroup,
  DesignVariantRow,
  SidebarPercentSlider
} from '@/components/sidebar';
import { cn } from '@/lib/utils';

function imageAssetBasename(path: string): string {
  const segment = path.split('/').pop();
  return segment && segment.length > 0 ? segment : path;
}

export interface LayerSourceImageRowProps {
  entry: LayerSourceImage;
  index: number;
  rowCount: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onVisibleChange: (visible: boolean) => void;
  onOpacityChange: (opacity: number) => void;
  onDelete: () => void;
}

export function LayerSourceImageRow({
  entry,
  index,
  rowCount,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onVisibleChange,
  onOpacityChange,
  onDelete
}: LayerSourceImageRowProps) {
  const previewUrl = sketchAssetUrl(entry.path);
  const basename = imageAssetBasename(entry.path);
  const title = `Image ${index + 1}`;
  const opacity = entry.opacity ?? 1;

  const fieldGroup = (
    <DesignVariantFieldGroup
      primary={(
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 px-2',
            !entry.visible && 'opacity-50'
          )}
        >
          <img
            src={previewUrl}
            alt=""
            className="size-7 shrink-0 rounded-sm object-cover ring-1 ring-white/15"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-medium text-foreground" title={basename}>
              {basename}
            </p>
            <p className="text-[10px] tabular-nums text-muted-foreground">
              {entry.width}
              <span aria-hidden>×</span>
              {entry.height}
            </p>
          </div>
        </div>
      )}
      trailing={
        rowCount <= 1 ? (
          <DesignRowPopover title={title} inline>
            <p className="truncate font-mono text-[11px] text-muted-foreground" title={entry.path}>
              {entry.path}
            </p>
            <SidebarPercentSlider
              id={`layer-source-image-opacity-${entry.id}`}
              label="Layer opacity"
              value={Math.round(opacity * 100)}
              onValueChange={(value) => onOpacityChange(value / 100)}
              min={0}
              max={100}
              step={1}
            />
          </DesignRowPopover>
        ) : undefined
      }
    />
  );

  if (rowCount <= 1) {
    return fieldGroup;
  }

  return (
    <DesignVariantRow
      reorder={{
        canMoveUp,
        canMoveDown,
        onMoveUp,
        onMoveDown
      }}
      visible={entry.visible}
      onVisibleChange={onVisibleChange}
      onDelete={onDelete}
      canDelete
      settings={(
        <DesignRowPopover title={title}>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={entry.path}>
            {entry.path}
          </p>
          <SidebarPercentSlider
            id={`layer-source-image-opacity-pop-${entry.id}`}
            label="Layer opacity"
            value={Math.round(opacity * 100)}
            onValueChange={(value) => onOpacityChange(value / 100)}
            min={0}
            max={100}
            step={1}
          />
        </DesignRowPopover>
      )}
      reserveSettingsSlot
    >
      {fieldGroup}
    </DesignVariantRow>
  );
}
