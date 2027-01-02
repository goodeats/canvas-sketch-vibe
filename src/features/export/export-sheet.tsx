import type { ExportScaleFactor, ExportSheetPreset } from '@shared/rolls/export';
import { EXPORT_QUALITY_DEFAULT, EXPORT_WIDTH_MAX } from '@shared/rolls/feed';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle
} from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { useIsMobile } from '@/hooks/use-mobile';
import { type ExportTarget, previewExportFilename } from './build-export-request';
import { downloadExport, toastExportSuccess } from './download-export';
import { ExportReadySheet } from './export-ready-sheet';
import { PrintExportPresetList } from './print-export-presets';
import type { ReadyExport } from './share-export';
import { useExportPreset } from './use-export-preset';

const SCALE_OPTIONS: { value: ExportScaleFactor; label: string }[] = [
  { value: 0.5, label: '0.5×' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
  { value: 4, label: '4×' }
];

function ExportSheetFields({
  preset,
  onChange,
  target,
  pending,
  onQuickPrintDownload
}: {
  preset: ExportSheetPreset;
  onChange: (preset: ExportSheetPreset) => void;
  target: ExportTarget;
  pending: boolean;
  onQuickPrintDownload: (printSize: string, format: 'png' | 'svg') => void;
}) {
  const preview = previewExportFilename(preset, target);
  const scaleDisabled = (scale: ExportScaleFactor) =>
    Math.round(target.canvasWidth * scale) > EXPORT_WIDTH_MAX;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border bg-muted/40 px-3 py-2">
        <p className="text-muted-foreground text-xs tracking-wide uppercase">Filename</p>
        <p className="font-mono text-sm break-all" data-testid="export-filename-preview">
          {preview.filename}
        </p>
        {target.frameLabel ? (
          <p className="text-muted-foreground mt-1 text-sm" data-testid="export-frame-label">
            Exporting {target.frameLabel}
          </p>
        ) : null}
        {preview.error ? (
          <p className="text-destructive mt-1 text-sm" role="alert">
            {preview.error}
          </p>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm tabular-nums">
            {preview.widthPx} × {preview.heightPx} px
            {preview.widthPx && preset.mode === 'print' ? ` · ${preset.dpi} DPI` : ''}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="export-format">Format</Label>
          <Select
            value={preset.format}
            onValueChange={(format) =>
              onChange({
                ...preset,
                format: format as ExportSheetPreset['format'],
                plot: format === 'svg' ? preset.plot : false
              })
            }
          >
            <SelectTrigger id="export-format" className="min-h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="png">PNG</SelectItem>
              <SelectItem value="svg">SVG</SelectItem>
              <SelectItem value="webp">WebP</SelectItem>
              <SelectItem value="jpg">JPG</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="export-mode">Size</Label>
          <Select
            value={preset.mode}
            onValueChange={(mode) =>
              onChange({
                ...preset,
                mode: mode as ExportSheetPreset['mode'],
                printSize: mode === 'print' ? (preset.printSize ?? '18x24') : preset.printSize
              })
            }
          >
            <SelectTrigger id="export-mode" className="min-h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="scale">Canvas scale</SelectItem>
              <SelectItem value="print">Print Export</SelectItem>
              <SelectItem value="custom">Custom width</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {preset.mode === 'scale' ? (
        <div className="flex flex-wrap gap-2">
          {SCALE_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={preset.scale === option.value ? 'default' : 'outline'}
              className="min-h-11 min-w-11"
              disabled={pending || scaleDisabled(option.value)}
              title={
                scaleDisabled(option.value)
                  ? `${option.label} exceeds the ${EXPORT_WIDTH_MAX}px width cap`
                  : undefined
              }
              onClick={() => onChange({ ...preset, scale: option.value })}
            >
              {option.label}
            </Button>
          ))}
        </div>
      ) : null}

      {preset.mode === 'custom' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="export-custom-width">Width (px)</Label>
          <Input
            id="export-custom-width"
            className="min-h-11"
            inputMode="numeric"
            value={preset.customWidth ?? ''}
            placeholder={`64–${EXPORT_WIDTH_MAX}`}
            onChange={(event) => {
              const value = event.target.value.trim();
              onChange({
                ...preset,
                customWidth: value ? Number(value) : null
              });
            }}
          />
        </div>
      ) : null}

      {preset.mode === 'print' ? (
        <div className="flex flex-col gap-3">
          <PrintExportPresetList
            selectedId={preset.printSize}
            pending={pending}
            dpi={preset.dpi}
            bleed={preset.bleed}
            cropMarks={preset.cropMarks}
            onSelect={(printSize) => onChange({ ...preset, printSize, mode: 'print' })}
            onDownload={onQuickPrintDownload}
          />
          <div className="flex flex-wrap gap-2">
            {[150, 300].map((dpi) => (
              <Button
                key={dpi}
                type="button"
                variant={preset.dpi === dpi ? 'default' : 'outline'}
                className="min-h-11"
                onClick={() => onChange({ ...preset, dpi })}
              >
                {dpi} DPI
              </Button>
            ))}
            <div className="flex min-w-[8rem] flex-1 flex-col gap-1.5">
              <Label htmlFor="export-custom-dpi" className="sr-only">
                Custom DPI
              </Label>
              <Input
                id="export-custom-dpi"
                className="min-h-11"
                inputMode="numeric"
                value={preset.dpi === 150 || preset.dpi === 300 ? '' : preset.dpi}
                placeholder="72–1200"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isInteger(value)) onChange({ ...preset, dpi: value });
                }}
              />
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={preset.bleed}
              onChange={(event) => onChange({ ...preset, bleed: event.target.checked })}
            />
            Bleed · 0.125 in past trim
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={preset.cropMarks}
              onChange={(event) => onChange({ ...preset, cropMarks: event.target.checked })}
            />
            Crop marks
          </label>
        </div>
      ) : null}

      {preset.format === 'svg' ? (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={preset.plot}
            onChange={(event) => onChange({ ...preset, plot: event.target.checked })}
          />
          Color-separated plotter SVG (no occlusion on random layouts)
        </label>
      ) : null}

      {preset.format === 'webp' || preset.format === 'jpg' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="export-quality">Quality ({preset.quality})</Label>
          <Slider
            id="export-quality"
            className="w-full"
            min={1}
            max={100}
            value={preset.quality || EXPORT_QUALITY_DEFAULT}
            onChange={(event) => onChange({ ...preset, quality: Number(event.target.value) })}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="export-prefix">Custom prefix</Label>
        <Input
          id="export-prefix"
          className="min-h-11"
          value={preset.prefix}
          placeholder="optional"
          onChange={(event) => onChange({ ...preset, prefix: event.target.value })}
        />
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={preset.includeMetadata}
          onChange={(event) => onChange({ ...preset, includeMetadata: event.target.checked })}
        />
        {preset.includeMetadata ? 'Include metadata' : 'Strip metadata'}
      </label>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={preset.sidecar}
          onChange={(event) => onChange({ ...preset, sidecar: event.target.checked })}
        />
        Download recipe sidecar (.json)
      </label>
    </div>
  );
}

export function ExportSheet({
  open,
  onOpenChange,
  target
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ExportTarget;
}) {
  const isMobile = useIsMobile();
  const [preset, setPreset] = useExportPreset();
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState<ReadyExport | null>(null);

  async function runDownload(next: ExportSheetPreset) {
    setPending(true);
    try {
      const outcome = await downloadExport(target, next);
      if (outcome.kind === 'ready') {
        setReady(outcome);
        onOpenChange(false);
        return;
      }
      if (outcome.kind === 'cancelled') return;
      toastExportSuccess(outcome.filename, next);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not export.');
    } finally {
      setPending(false);
    }
  }

  async function onDownload() {
    await runDownload(preset);
  }

  async function onQuickPrintDownload(printSize: string, format: 'png' | 'svg') {
    await runDownload({
      ...preset,
      mode: 'print',
      printSize,
      format,
      plot: false,
      dpi: preset.dpi || 300
    });
  }

  const fields = (
    <ExportSheetFields
      preset={preset}
      onChange={setPreset}
      target={target}
      pending={pending}
      onQuickPrintDownload={(printSize, format) => void onQuickPrintDownload(printSize, format)}
    />
  );
  const actions = (
    <Button type="button" className="min-h-11 w-full" disabled={pending} onClick={() => void onDownload()}>
      <Download />
      {pending ? 'Exporting…' : 'Download'}
    </Button>
  );

  const content = isMobile ? (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[96dvh]">
        <DrawerHeader>
          <DrawerTitle>Export</DrawerTitle>
          <DrawerDescription>
            Choose format, size, and Print Export presets for Printful-ready downloads.
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-2">{fields}</div>
        <DrawerFooter>{actions}</DrawerFooter>
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>
            Choose format, size, and Print Export presets for Printful-ready downloads.
          </DialogDescription>
        </DialogHeader>
        {fields}
        <DialogFooter>{actions}</DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return (
    <>
      {content}
      <ExportReadySheet
        ready={ready}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setReady(null);
        }}
        onShared={(saved) => toastExportSuccess(saved.filename, preset)}
      />
    </>
  );
}

export function ExportSheetTrigger({
  target,
  className,
  label = 'Export'
}: {
  target: ExportTarget;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" className={className ?? 'min-h-11'} onClick={() => setOpen(true)}>
        <Download />
        {label}
      </Button>
      <ExportSheet open={open} onOpenChange={setOpen} target={target} />
    </>
  );
}
