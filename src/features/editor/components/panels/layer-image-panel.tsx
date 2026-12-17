import { StarredPromptImportPopover } from '@features/generation/components/starred-prompt-import-popover';
import { deleteSketchAsset, uploadSketchAsset } from '@features/sketches/api/sketch-client';
import {
  buildLayerSourceImageUpload,
  prepareSketchImageForUpload
} from '@features/sketches/lib/prepare-sketch-image-upload';
import { PHOTO_FILE_ACCEPT } from '@shared/photo';
import {
  addLayerSourceImage,
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_FRAME_X,
  DEFAULT_FRAME_Y,
  DEFAULT_IMAGE_FIT,
  formatSketchImageBytes,
  type LayerSourceImage,
  removeLayerSourceImage,
  reorderLayerSourceImage,
  resolveLayerSourceImages,
  resolveSketchAssetFilename,
  type SketchDraft,
  type SketchListItem,
  updateLayerSourceImage
} from '@shared/sketch';
import { ImageIcon, Loader2Icon, PlusIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { toast } from 'sonner';
import {
  DesignRowSelect,
  DesignVariantFieldGroup,
  IMAGE_FIT_OPTIONS,
  LayerFrameFields,
  ListDesignPanel,
  PALETTE_EDITOR_POPOVER_CLASS
} from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { InspectorPanelPopover } from './inspector-panel';
import { LayerSourceImageRow } from './layer-source-image-row';
import { useLayerFieldBinding } from './use-layer-field-binding';
import { ensureLayerGroupOverride, useLayerGroupParamsPrefix } from './use-layer-group-params-prefix';
import { useParamBinding } from './use-param-binding';

interface LayerImagePanelProps {
  persistedSketch: SketchListItem | null;
}

export function LayerImagePanel({ persistedSketch }: LayerImagePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { getValues, setValue } = useFormContext<SketchDraft>();
  const sourceImagesBinding = useLayerFieldBinding('sourceImages');
  const tone = useLayerFieldBinding('tone');
  const imageFit = useLayerFieldBinding('imageFit');
  const imageHideInOutput = useLayerFieldBinding('imageHideInOutput');
  const frameX = useLayerFieldBinding('frameX');
  const frameY = useLayerFieldBinding('frameY');
  const frameWidth = useLayerFieldBinding('frameWidth');
  const frameHeight = useLayerFieldBinding('frameHeight');
  const fillBasisPath = useLayerGroupParamsPrefix('fill');
  const fillBasis = useParamBinding(fillBasisPath, 'fillBasis');

  const sketchId = persistedSketch?.id;
  const layerIndex = sourceImagesBinding.layerIndex;
  const sourceImages = resolveLayerSourceImages({
    sourceImages: sourceImagesBinding.value,
    sourceImage: getValues(`layers.${layerIndex}.sourceImage`)
  });
  const hasImages = sourceImages.length > 0;
  const fitValue = imageFit.value ?? DEFAULT_IMAGE_FIT;

  const setSourceImages = (next: LayerSourceImage[]) => {
    sourceImagesBinding.onChange(next.length > 0 ? next : undefined);
    setValue(`layers.${layerIndex}.sourceImage`, undefined, { shouldDirty: true });
    if (next.length === 0) {
      tone.onChange(undefined);
    }
  };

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
      const prepared = await prepareSketchImageForUpload(file);
      const uploaded = await uploadSketchAsset(sketchId, prepared.file);
      const next = addLayerSourceImage(sourceImages, buildLayerSourceImageUpload(uploaded, prepared));
      setSourceImages(next);

      if (!imageFit.value) {
        imageFit.onChange(DEFAULT_IMAGE_FIT);
      }
      if (sourceImages.length === 0) {
        ensureLayerGroupOverride(getValues, setValue, layerIndex, 'fill');
        fillBasis.onChange('pixel');
      }
      if (prepared.compressed) {
        toast.success(
          `Image compressed (${formatSketchImageBytes(prepared.originalBytes)} → ${formatSketchImageBytes(prepared.finalBytes)}) and uploaded.`
        );
      } else {
        toast.success('Image uploaded.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = async (id: string) => {
    const removed = sourceImages.find((entry) => entry.id === id);
    const next = removeLayerSourceImage(sourceImages, id);
    setSourceImages(next);

    if (next.length === 0 && fillBasis.value === 'pixel') {
      ensureLayerGroupOverride(getValues, setValue, layerIndex, 'fill');
      fillBasis.onChange('paletteLoop');
    }

    if (!sketchId || !removed) {
      return;
    }

    const filename = resolveSketchAssetFilename(removed.path, sketchId);
    if (!filename) {
      return;
    }

    try {
      await deleteSketchAsset(sketchId, filename);
    } catch {
      toast.error('Image removed from layer but the asset file could not be deleted.');
    }
  };

  const resetFrame = () => {
    frameX.onChange(DEFAULT_FRAME_X);
    frameY.onChange(DEFAULT_FRAME_Y);
    frameWidth.onChange(DEFAULT_FRAME_WIDTH);
    frameHeight.onChange(DEFAULT_FRAME_HEIGHT);
  };

  const settingsPopover = (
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
  );

  return (
    <ListDesignPanel
      title="Image"
      headerActions={
        <>
          {settingsPopover}
          <StarredPromptImportPopover
            sketchId={sketchId}
            sourceImages={sourceImages}
            disabled={isUploading}
            onImport={setSourceImages}
            onFirstImport={() => {
              if (!imageFit.value) {
                imageFit.onChange(DEFAULT_IMAGE_FIT);
              }
              ensureLayerGroupOverride(getValues, setValue, layerIndex, 'fill');
              fillBasis.onChange('pixel');
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 text-muted-foreground hover:text-foreground"
            aria-label="Add image"
            title={sketchId ? 'Add image' : 'Save sketch before uploading'}
            disabled={!sketchId || isUploading}
            onClick={handleChooseFile}
          >
            {isUploading ? (
              <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <PlusIcon className="size-3.5" aria-hidden />
            )}
          </Button>
        </>
      }
      footer={
        hasImages ? (
          <div className="space-y-2">
            <DesignVariantFieldGroup
              primary={
                <DesignRowSelect
                  id="layer-image-fit-inline"
                  value={fitValue}
                  onValueChange={(value) => imageFit.onChange(value)}
                  options={IMAGE_FIT_OPTIONS}
                  placeholder="Image fit"
                />
              }
            />
            <p className="px-0.5 text-[11px] text-muted-foreground">
              Images composite bottom → top. Reorder to change what paints on top.
            </p>
          </div>
        ) : undefined
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={PHOTO_FILE_ACCEPT}
        className="hidden"
        onChange={handleFileChange}
      />

      {hasImages ? (
        sourceImages.map((entry, index) => (
          <LayerSourceImageRow
            key={entry.id}
            entry={entry}
            index={index}
            rowCount={sourceImages.length}
            canMoveUp={index > 0}
            canMoveDown={index < sourceImages.length - 1}
            onMoveUp={() => setSourceImages(reorderLayerSourceImage(sourceImages, index, -1))}
            onMoveDown={() => setSourceImages(reorderLayerSourceImage(sourceImages, index, 1))}
            onVisibleChange={(visible) =>
              setSourceImages(updateLayerSourceImage(sourceImages, entry.id, { visible }))
            }
            onOpacityChange={(opacity) =>
              setSourceImages(updateLayerSourceImage(sourceImages, entry.id, { opacity }))
            }
            onDelete={() => handleRemoveImage(entry.id)}
          />
        ))
      ) : (
        <div className="flex items-center gap-2 rounded-md border border-dashed border-border/60 px-2 py-3 text-xs text-muted-foreground">
          <ImageIcon className="size-4 shrink-0 opacity-60" aria-hidden />
          <span>{sketchId ? 'No images — use + to upload' : 'Save sketch to upload images'}</span>
        </div>
      )}
    </ListDesignPanel>
  );
}
