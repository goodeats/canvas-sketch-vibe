import { ASPECT_PRESETS, type AspectPreset, aspectPresetFor } from '@shared/sketch';
import { Button } from '@/components/ui/button';

export function AspectPresets({
  width,
  height,
  onPick
}: {
  width: number | string;
  height: number | string;
  onPick: (preset: AspectPreset) => void;
}) {
  const active = aspectPresetFor(width, height);
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
      <legend className="sr-only">Canvas aspect ratio</legend>
      {ASPECT_PRESETS.map((preset) => {
        const selected = active?.value === preset.value;
        return (
          <Button
            key={preset.value}
            type="button"
            variant={selected ? 'secondary' : 'outline'}
            className="min-h-11"
            aria-pressed={selected}
            aria-label={`${preset.label} (${preset.width}×${preset.height})`}
            onClick={() => onPick(preset)}
          >
            {preset.label}
          </Button>
        );
      })}
    </fieldset>
  );
}
