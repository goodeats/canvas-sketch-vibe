import { ExportReadySheet } from '@features/export/export-ready-sheet';
import type { ReadyExport } from '@features/export/share-export';
import { downloadSketchExport } from '@features/preview/export/canvas2d-export';
import { buildPreviewSketch } from '@features/sketches/model/sketch-draft';
import type { SketchListItem } from '@shared/sketch';
import {
  formatExportPixelDimensions,
  mergeExportSettings,
  paperSizePresetKeys,
  paperSizePresets,
  resolveExportPixelSize,
  type SketchDraft
} from '@shared/sketch';
import { DownloadIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InspectorPanelPopover } from './inspector-panel';

interface FrameExportPopoverProps {
  persistedSketch: SketchListItem | null;
}

export function FrameExportPopover({ persistedSketch }: FrameExportPopoverProps) {
  const { control, watch, getValues } = useFormContext<SketchDraft>();
  const [isExporting, setIsExporting] = useState(false);
  const [ready, setReady] = useState<ReadyExport | null>(null);
  const exportSettings = watch('export');
  const canvasWidth = watch('params.canvasWidth');
  const canvasHeight = watch('params.canvasHeight');
  const sketchName = watch('name');

  const outputLabel = useMemo(() => {
    const settings = mergeExportSettings(exportSettings);
    const size = resolveExportPixelSize(settings, canvasWidth, canvasHeight);
    return formatExportPixelDimensions(size);
  }, [canvasHeight, canvasWidth, exportSettings]);

  const dimensionMode = exportSettings?.dimensionMode ?? 'frame';
  const showPreset = dimensionMode === 'preset';
  const showCustom = dimensionMode === 'custom';

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const draft = getValues();
      const sketch = buildPreviewSketch(draft, persistedSketch);
      const outcome = await downloadSketchExport(sketch);
      if (outcome.kind === 'ready') {
        setReady(outcome);
      } else if (outcome.kind === 'shared') {
        toast.success('Export saved');
      } else if (outcome.kind === 'downloaded') {
        toast.success('Export downloaded');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Export failed.';
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <InspectorPanelPopover title="Export" className="w-72">
      <Controller
        name="export.dimensionMode"
        control={control}
        render={({ field }) => (
          <div className="grid gap-2">
            <Label htmlFor="export-dimension-mode">Output size</Label>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="export-dimension-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="frame">Match frame (W × H px)</SelectItem>
                <SelectItem value="preset">Paper preset</SelectItem>
                <SelectItem value="custom">Custom size</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      />

      {showPreset ? (
        <Controller
          name="export.preset"
          control={control}
          render={({ field }) => (
            <div className="grid gap-2">
              <Label htmlFor="export-preset">Preset</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="export-preset" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {paperSizePresetKeys.map((key) => (
                    <SelectItem key={key} value={key}>
                      {paperSizePresets[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
      ) : null}

      {showCustom ? (
        <div className="grid grid-cols-2 gap-2">
          <Controller
            name="export.customWidth"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-custom-width">Width</Label>
                <Input
                  id="export-custom-width"
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={field.value}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                />
              </div>
            )}
          />
          <Controller
            name="export.customHeight"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-custom-height">Height</Label>
                <Input
                  id="export-custom-height"
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={field.value}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                />
              </div>
            )}
          />
        </div>
      ) : null}

      {dimensionMode !== 'frame' ? (
        <>
          <Controller
            name="export.units"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-units">Units</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="export-units" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in">Inches</SelectItem>
                    <SelectItem value="mm">Millimeters</SelectItem>
                    <SelectItem value="px">Pixels</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          <Controller
            name="export.pixelsPerInch"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-ppi">Pixels per inch</Label>
                <Input
                  id="export-ppi"
                  type="number"
                  min={72}
                  max={1200}
                  step={1}
                  value={field.value}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                />
              </div>
            )}
          />
          <Controller
            name="export.bleed"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-bleed">Bleed</Label>
                <Input
                  id="export-bleed"
                  type="number"
                  min={0}
                  step={0.0625}
                  value={field.value}
                  onChange={(event) => field.onChange(Number(event.target.value))}
                />
              </div>
            )}
          />
          <Controller
            name="export.orientation"
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="export-orientation">Orientation</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="export-orientation" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="portrait">Portrait</SelectItem>
                    <SelectItem value="landscape">Landscape</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          />
        </>
      ) : null}

      <Controller
        name="export.encoding"
        control={control}
        render={({ field }) => (
          <div className="grid gap-2">
            <Label htmlFor="export-encoding">Format</Label>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="export-encoding" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="image/png">PNG</SelectItem>
                <SelectItem value="image/jpeg">JPEG</SelectItem>
                <SelectItem value="image/webp">WebP</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      />

      {exportSettings?.encoding !== 'image/png' ? (
        <Controller
          name="export.encodingQuality"
          control={control}
          render={({ field }) => (
            <div className="grid gap-2">
              <Label htmlFor="export-quality">Quality</Label>
              <Input
                id="export-quality"
                type="number"
                min={0.1}
                max={1}
                step={0.05}
                value={field.value}
                onChange={(event) => field.onChange(Number(event.target.value))}
              />
            </div>
          )}
        />
      ) : null}

      <Controller
        name="export.filePrefix"
        control={control}
        render={({ field }) => (
          <div className="grid gap-2">
            <Label htmlFor="export-prefix">File prefix</Label>
            <Input
              id="export-prefix"
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
            />
          </div>
        )}
      />

      <p className="text-xs text-muted-foreground">
        Output: {outputLabel}
        {dimensionMode !== 'frame' ? ' — artwork scales to fit trim area.' : ''}
      </p>

      <Button type="button" className="w-full" disabled={isExporting} onClick={() => void handleExport()}>
        <DownloadIcon data-icon="inline-start" />
        {isExporting ? 'Exporting…' : `Export ${sketchName || 'sketch'}`}
      </Button>
      <ExportReadySheet
        ready={ready}
        onOpenChange={(open) => {
          if (!open) setReady(null);
        }}
      />
    </InspectorPanelPopover>
  );
}
