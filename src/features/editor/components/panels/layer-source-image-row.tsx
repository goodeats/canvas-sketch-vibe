import { type LayerSourceImage, layerSourceImageDisplayName, sketchAssetUrl } from '@shared/sketch';
import {
  DesignRowPopover,
  DesignVariantFieldGroup,
  DesignVariantRow,
  SidebarPercentSlider
} from '@/components/sidebar';
import { opacityPercent } from '@/components/sidebar/fields/sidebar-opacity-field';
import { cn } from '@/lib/utils';
import { LayerSourceImageMetadataDetails } from './layer-source-image-metadata-details';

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

function imageSettingsPopover(
  title: string,
  entry: LayerSourceImage,
  opacity: number,
  onOpacityChange: (value: number) => void
) {
  return (
    <DesignRowPopover title={title}>
      <LayerSourceImageMetadataDetails entry={entry} />
      <SidebarPercentSlider
        id={`layer-source-image-opacity-pop-${entry.id}`}
        label="Layer opacity (%)"
        value={opacityPercent(opacity)}
        onValueChange={(value) => onOpacityChange(value / 100)}
        min={0}
        max={100}
        step={1}
      />
    </DesignRowPopover>
  );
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
  const displayName = layerSourceImageDisplayName(entry);
  const title = `Image ${index + 1}`;
  const opacity = entry.opacity ?? 1;
  const multi = rowCount > 1;

  return (
    <DesignVariantRow
      showReorder={multi}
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
      settings={imageSettingsPopover(title, entry, opacity, onOpacityChange)}
      reserveSettingsSlot
    >
      <DesignVariantFieldGroup
        primary={
          <div className={cn('flex min-w-0 flex-1 items-center gap-2 px-2', !entry.visible && 'opacity-50')}>
            <img
              src={previewUrl}
              alt=""
              className="size-7 shrink-0 rounded-sm object-cover ring-1 ring-white/15"
            />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-xs font-medium text-foreground" title={displayName}>
                {displayName}
              </p>
              <p className="text-[10px] tabular-nums text-muted-foreground">
                {entry.width}
                <span aria-hidden>×</span>
                {entry.height}
              </p>
            </div>
          </div>
        }
      />
    </DesignVariantRow>
  );
}
