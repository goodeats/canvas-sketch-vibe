import { useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { ImageIcon, Trash2Icon, UploadIcon } from 'lucide-react';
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
  SidebarPercentSlider,
  SidebarSelectField
} from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { uploadSketchAsset } from '@features/sketches/api/sketchClient';
import { InspectorPanel, InspectorPanelPopover } from './InspectorPanel';
import { ensureLayerGroupOverride, useLayerGroupParamsPrefix } from './useLayerGroupParamsPrefix';
import { useLayerFieldBinding } from './useLayerFieldBinding';
import { useParamBinding } from './useParamBinding';

interface LayerImagePanelProps {
  persistedSketch: SketchListItem | null;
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

  return (
    <InspectorPanel
      title="Image"
      popover={(
        <InspectorPanelPopover title="Image settings">
          <SidebarSelectField
            id="layer-image-fit"
            label="Fit"
            value={fitValue}
            onValueChange={(value) => imageFit.onChange(value)}
            options={IMAGE_FIT_OPTIONS}
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-3.5 rounded border border-input"
              checked={imageHideInOutput.value ?? true}
              onChange={(event) => imageHideInOutput.onChange(event.target.checked)}
            />
            Hide source in output (triangles only)
          </label>
          <div className="space-y-2 border-t border-border/60 pt-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Layer frame (%)</Label>
              <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={resetFrame}>
                Reset to full
              </Button>
            </div>
            <SidebarPercentSlider
              id="layer-frame-x"
              label="X"
              value={frameX.value ?? DEFAULT_FRAME_X}
              onValueChange={frameX.onChange}
              min={0}
              max={100}
              step={1}
            />
            <SidebarPercentSlider
              id="layer-frame-y"
              label="Y"
              value={frameY.value ?? DEFAULT_FRAME_Y}
              onValueChange={frameY.onChange}
              min={0}
              max={100}
              step={1}
            />
            <SidebarPercentSlider
              id="layer-frame-width"
              label="Width"
              value={frameWidth.value ?? DEFAULT_FRAME_WIDTH}
              onValueChange={frameWidth.onChange}
              min={1}
              max={100}
              step={1}
            />
            <SidebarPercentSlider
              id="layer-frame-height"
              label="Height"
              value={frameHeight.value ?? DEFAULT_FRAME_HEIGHT}
              onValueChange={frameHeight.onChange}
              min={1}
              max={100}
              step={1}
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
        primary={(
          <div className="flex h-7 min-w-0 flex-1 items-center gap-2 px-1.5">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt=""
                className="size-6 shrink-0 rounded object-cover ring-1 ring-white/15"
              />
            ) : (
              <span className="flex size-6 shrink-0 items-center justify-center rounded bg-muted/60 text-muted-foreground">
                <ImageIcon className="size-3.5" aria-hidden />
              </span>
            )}
            <span className="min-w-0 truncate text-[11px] text-muted-foreground">
              {hasImage
                ? `${sourceImage.value!.width}×${sourceImage.value!.height}`
                : sketchId
                  ? 'No image'
                  : 'Save sketch to upload'}
            </span>
          </div>
        )}
        secondary={(
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Upload image"
              title={sketchId ? 'Upload image' : 'Save sketch before uploading'}
              disabled={!sketchId || isUploading}
              onClick={handleChooseFile}
            >
              <UploadIcon className="size-3.5" />
            </Button>
            {hasImage ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove image"
                title="Remove image"
                onClick={handleRemoveImage}
              >
                <Trash2Icon className="size-3.5" />
              </Button>
            ) : null}
          </div>
        )}
      />

      {hasImage ? (
        <div className="px-2.5 pb-2">
          <DesignRowSelect
            id="layer-image-fit-inline"
            value={fitValue}
            onValueChange={(value) => imageFit.onChange(value)}
            options={IMAGE_FIT_OPTIONS}
            placeholder="Image fit"
          />
          <p className="mt-1 truncate text-[10px] text-muted-foreground" title={sourceImage.value!.path}>
            {sourceImage.value!.path}
          </p>
        </div>
      ) : null}
    </InspectorPanel>
  );
}
