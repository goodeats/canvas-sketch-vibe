import { useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { ImageIcon, Loader2Icon, Trash2Icon, UploadIcon } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_FRAME_X,
  DEFAULT_FRAME_Y,
  DEFAULT_IMAGE_FIT,
  sketchAssetUrl,
  type SketchDraft,
  type SketchListItem
} from '@shared/sketch';
import {
  DesignRowSelect,
  DesignVariantFieldGroup,
  IMAGE_FIT_OPTIONS,
  LayerFrameFields,
  PALETTE_EDITOR_POPOVER_CLASS
} from '@/components/sidebar';
import { inspectorRowActionClass } from '@/components/sidebar/inspectorRowSurface';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { uploadSketchAsset } from '@features/sketches/api/sketchClient';
import { InspectorPanel, InspectorPanelPopover } from './InspectorPanel';
import { ensureLayerGroupOverride, useLayerGroupParamsPrefix } from './useLayerGroupParamsPrefix';
import { useLayerFieldBinding } from './useLayerFieldBinding';
import { useParamBinding } from './useParamBinding';

interface LayerImagePanelProps {
  persistedSketch: SketchListItem | null;
}

function imageAssetBasename(path: string): string {
  const segment = path.split('/').pop();
  return segment && segment.length > 0 ? segment : path;
}

export function LayerImagePanel({ persistedSketch }: LayerImagePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { getValues, setValue } = useFormContext<SketchDraft>();
  const sourceImage = useLayerFieldBinding('sourceImage');
  const imageFit = useLayerFieldBinding('imageFit');
  const imageHideInOutput = useLayerFieldBinding('imageHideInOutput');
  const frameX = useLayerFieldBinding('frameX');
  const frameY = useLayerFieldBinding('frameY');
  const frameWidth = useLayerFieldBinding('frameWidth');
  const frameHeight = useLayerFieldBinding('frameHeight');
  const fillBasisPath = useLayerGroupParamsPrefix('fill');
  const fillBasis = useParamBinding(fillBasisPath, 'fillBasis');

  const sketchId = persistedSketch?.id;
  const hasImage = Boolean(sourceImage.value?.path);
  const previewUrl = hasImage ? sketchAssetUrl(sourceImage.value!.path) : undefined;
  const fitValue = imageFit.value ?? DEFAULT_IMAGE_FIT;
  const imagePath = sourceImage.value?.path;
  const imageBasename = imagePath ? imageAssetBasename(imagePath) : undefined;

  const handleChooseFile = () => {
    if (!sketchId) {
      toast.error('Save the sketch before uploading an image.');
      return;
    }

    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file || !sketchId) {
      return;
    }

    setIsUploading(true);

    try {
      const uploaded = await uploadSketchAsset(sketchId, file);
      sourceImage.onChange({
        path: uploaded.path,
        width: uploaded.width,
        height: uploaded.height,
        mimeType: uploaded.mimeType
      });
      if (!imageFit.value) {
        imageFit.onChange(DEFAULT_IMAGE_FIT);
      }
      ensureLayerGroupOverride(getValues, setValue, sourceImage.layerIndex, 'fill');
      fillBasis.onChange('pixel');
      toast.success('Image uploaded.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = () => {
    sourceImage.onChange(undefined);
    if (fillBasis.value === 'pixel') {
      ensureLayerGroupOverride(getValues, setValue, sourceImage.layerIndex, 'fill');
      fillBasis.onChange('paletteLoop');
    }
  };

  const resetFrame = () => {
    frameX.onChange(DEFAULT_FRAME_X);
    frameY.onChange(DEFAULT_FRAME_Y);
    frameWidth.onChange(DEFAULT_FRAME_WIDTH);
    frameHeight.onChange(DEFAULT_FRAME_HEIGHT);
  };

  const assetActions = (
    <div className="flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={inspectorRowActionClass}
        aria-label="Upload image"
        title={sketchId ? 'Upload image' : 'Save sketch before uploading'}
        disabled={!sketchId || isUploading}
        onClick={handleChooseFile}
      >
        {isUploading ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <UploadIcon className="size-3.5" aria-hidden />
        )}
      </Button>
      {hasImage ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={inspectorRowActionClass}
          aria-label="Remove image"
          title="Remove image"
          disabled={isUploading}
          onClick={handleRemoveImage}
        >
          <Trash2Icon className="size-3.5" aria-hidden />
        </Button>
      ) : null}
    </div>
  );

  return (
    <InspectorPanel
      title="Image"
      bodyLayout="stack"
      popover={(
        <InspectorPanelPopover
          title="Image settings"
          className={PALETTE_EDITOR_POPOVER_CLASS}
          bodyClassName="space-y-3"
        >
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-3.5 rounded border border-input"
              checked={imageHideInOutput.value ?? true}
              onChange={(event) => imageHideInOutput.onChange(event.target.checked)}
            />
            Hide source in output (triangles only)
          </label>
          <div className="border-t border-border/60 pt-3">
            <LayerFrameFields
              frameX={frameX.value ?? DEFAULT_FRAME_X}
              onFrameXChange={frameX.onChange}
              frameY={frameY.value ?? DEFAULT_FRAME_Y}
              onFrameYChange={frameY.onChange}
              frameWidth={frameWidth.value ?? DEFAULT_FRAME_WIDTH}
              onFrameWidthChange={frameWidth.onChange}
              frameHeight={frameHeight.value ?? DEFAULT_FRAME_HEIGHT}
              onFrameHeightChange={frameHeight.onChange}
              onReset={resetFrame}
            />
          </div>
        </InspectorPanelPopover>
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <DesignVariantFieldGroup
        trailing={assetActions}
        primary={(
          <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt=""
                className="size-7 shrink-0 rounded-sm object-cover ring-1 ring-white/15"
              />
            ) : (
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-sm',
                  'bg-muted/50 text-muted-foreground ring-1 ring-border/50'
                )}
              >
                <ImageIcon className="size-3.5" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1 leading-tight">
              {hasImage && imageBasename ? (
                <>
                  <p className="truncate text-xs font-medium text-foreground" title={imageBasename}>
                    {imageBasename}
                  </p>
                  <p className="text-[10px] tabular-nums text-muted-foreground">
                    {sourceImage.value!.width}
                    <span aria-hidden>×</span>
                    {sourceImage.value!.height}
                  </p>
                </>
              ) : (
                <p className="truncate text-xs text-muted-foreground">
                  {sketchId ? 'No image — upload to sample' : 'Save sketch to upload'}
                </p>
              )}
            </div>
          </div>
        )}
      />

      {hasImage && imagePath ? (
        <>
          <DesignVariantFieldGroup
            primary={(
              <DesignRowSelect
                id="layer-image-fit-inline"
                value={fitValue}
                onValueChange={(value) => imageFit.onChange(value)}
                options={IMAGE_FIT_OPTIONS}
                placeholder="Image fit"
              />
            )}
          />
          <p
            className="-mt-0.5 truncate px-0.5 font-mono text-[11px] text-muted-foreground"
            title={imagePath}
          >
            {imagePath}
          </p>
        </>
      ) : null}
    </InspectorPanel>
  );
}
