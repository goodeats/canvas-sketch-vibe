import {
  clampLayerFrameAxis,
  clampLayerFrameSize,
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_FRAME_X,
  DEFAULT_FRAME_Y,
  LAYER_FRAME_SIZE_MIN
} from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DesignVariantFieldGroup } from '../shell/design-variant-row';
import { DesignRowNumberValue } from './design-row-fields';

export interface LayerFrameFieldsProps {
  frameX: number;
  onFrameXChange: (value: number) => void;
  frameY: number;
  onFrameYChange: (value: number) => void;
  frameWidth: number;
  onFrameWidthChange: (value: number) => void;
  frameHeight: number;
  onFrameHeightChange: (value: number) => void;
  onReset?: () => void;
  idPrefix?: string;
}

export function LayerFrameFields({
  frameX,
  onFrameXChange,
  frameY,
  onFrameYChange,
  frameWidth,
  onFrameWidthChange,
  frameHeight,
  onFrameHeightChange,
  onReset,
  idPrefix = 'layer-frame'
}: LayerFrameFieldsProps) {
  return (
    <div className="flex w-full min-w-[15rem] flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs text-muted-foreground">Layer frame (% of canvas)</Label>
        {onReset ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 shrink-0 px-2 text-[11px]"
            onClick={onReset}
          >
            Reset to full
          </Button>
        ) : null}
      </div>
      <DesignVariantFieldGroup
        primary={
          <DesignRowNumberValue
            id={`${idPrefix}-x`}
            value={frameX}
            onValueChange={(value) => onFrameXChange(clampLayerFrameAxis(value))}
            prefix="X"
            suffix="%"
            className="min-w-0 flex-1"
            inputProps={{ step: 1, 'aria-label': 'Frame X' }}
          />
        }
        secondary={
          <DesignRowNumberValue
            id={`${idPrefix}-y`}
            value={frameY}
            onValueChange={(value) => onFrameYChange(clampLayerFrameAxis(value))}
            prefix="Y"
            suffix="%"
            className="min-w-0 flex-1"
            inputProps={{ step: 1, 'aria-label': 'Frame Y' }}
          />
        }
      />
      <DesignVariantFieldGroup
        primary={
          <DesignRowNumberValue
            id={`${idPrefix}-width`}
            value={frameWidth}
            onValueChange={(value) => onFrameWidthChange(clampLayerFrameSize(value))}
            prefix="W"
            suffix="%"
            className="min-w-0 flex-1"
            inputProps={{ min: LAYER_FRAME_SIZE_MIN, step: 1, 'aria-label': 'Frame width' }}
          />
        }
        secondary={
          <DesignRowNumberValue
            id={`${idPrefix}-height`}
            value={frameHeight}
            onValueChange={(value) => onFrameHeightChange(clampLayerFrameSize(value))}
            prefix="H"
            suffix="%"
            className="min-w-0 flex-1"
            inputProps={{ min: LAYER_FRAME_SIZE_MIN, step: 1, 'aria-label': 'Frame height' }}
          />
        }
      />
    </div>
  );
}

export const layerFrameFieldDefaults = {
  frameX: DEFAULT_FRAME_X,
  frameY: DEFAULT_FRAME_Y,
  frameWidth: DEFAULT_FRAME_WIDTH,
  frameHeight: DEFAULT_FRAME_HEIGHT
} as const;
