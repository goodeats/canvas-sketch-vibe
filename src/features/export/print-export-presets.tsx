import {
  PAPER_EXPORT_PRESETS,
  PRINTFUL_EXPORT_PRESETS,
  type PrintExportPreset,
  resolvePrintExportPixels
} from '@shared/rolls/print';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function PresetRow({
  preset,
  selected,
  pending,
  dpi,
  bleed,
  cropMarks,
  onSelect,
  onDownload
}: {
  preset: PrintExportPreset;
  selected: boolean;
  pending: boolean;
  dpi: number;
  bleed: boolean;
  cropMarks: boolean;
  onSelect: () => void;
  onDownload: (format: 'png' | 'svg') => void;
}) {
  let pixels: { widthPx: number; heightPx: number; dpi: number };
  let error: string | null = null;
  try {
    pixels = resolvePrintExportPixels(preset, { dpi, bleed, cropMarks });
  } catch (caught) {
    pixels = { widthPx: 0, heightPx: 0, dpi };
    error = caught instanceof Error ? caught.message : 'That print size is not available.';
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border px-3 py-2.5 transition-colors',
        selected ? 'border-primary bg-surface-raised' : 'border-hairline bg-surface-sunken/40'
      )}
      data-testid={`print-export-preset-${preset.id}`}
      data-selected={selected ? 'true' : 'false'}
    >
      <button
        type="button"
        className="flex min-h-11 w-full flex-col items-start gap-1 rounded-md text-left focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={onSelect}
        aria-pressed={selected}
      >
        <span className="flex w-full flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{preset.label}</span>
          <Badge variant="muted" size="compact">
            {pixels.dpi} DPI
          </Badge>
          <Badge variant="outline" size="compact">
            {preset.aspectRatio}
          </Badge>
        </span>
        <span className="text-muted-foreground text-xs tabular-nums">
          {preset.physicalLabel}
          {pixels.widthPx > 0 ? ` · ${pixels.widthPx} × ${pixels.heightPx} px` : ''}
        </span>
        {error ? (
          <span className="text-destructive text-xs" role="alert">
            {error}
          </span>
        ) : null}
      </button>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 flex-1"
          disabled={pending || Boolean(error)}
          onClick={() => onDownload('png')}
        >
          PNG
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 flex-1"
          disabled={pending || Boolean(error)}
          onClick={() => onDownload('svg')}
        >
          Master SVG
        </Button>
      </div>
    </div>
  );
}

export function PrintExportPresetList({
  selectedId,
  pending,
  dpi,
  bleed,
  cropMarks,
  onSelect,
  onDownload
}: {
  selectedId: string | null;
  pending: boolean;
  dpi: number;
  bleed: boolean;
  cropMarks: boolean;
  onSelect: (id: string) => void;
  onDownload: (id: string, format: 'png' | 'svg') => void;
}) {
  return (
    <div className="flex flex-col gap-4" data-testid="print-export-presets">
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs tracking-wide uppercase">Printful masters</p>
        <div className="flex flex-col gap-2">
          {PRINTFUL_EXPORT_PRESETS.map((preset) => (
            <PresetRow
              key={preset.id}
              preset={preset}
              selected={selectedId === preset.id}
              pending={pending}
              dpi={dpi}
              bleed={bleed}
              cropMarks={cropMarks}
              onSelect={() => onSelect(preset.id)}
              onDownload={(format) => onDownload(preset.id, format)}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs tracking-wide uppercase">More paper sizes</p>
        <div className="flex flex-col gap-2">
          {PAPER_EXPORT_PRESETS.map((preset) => (
            <PresetRow
              key={preset.id}
              preset={preset}
              selected={selectedId === preset.id}
              pending={pending}
              dpi={dpi}
              bleed={bleed}
              cropMarks={cropMarks}
              onSelect={() => onSelect(preset.id)}
              onDownload={(format) => onDownload(preset.id, format)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export type { PrintExportPreset };
