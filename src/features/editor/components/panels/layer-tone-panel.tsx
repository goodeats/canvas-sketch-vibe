import {
  type SketchDraft,
  type SketchTone,
  setSketchLayerTone,
  setToneAmountOn,
  setToneHueRangeOn,
  setToneModeOn,
  setTonePresetOn,
  setToneTargetOn,
  TONE_PRESETS,
  type ToneMode,
  type TonePreset,
  type ToneTarget,
  tonePresetOf
} from '@shared/sketch';
import { useFormContext } from 'react-hook-form';
import { ListDesignPanel, SidebarNumberField, SidebarSelectField } from '@/components/sidebar';
import { Slider } from '@/components/ui/slider';
import {
  useActiveLayer,
  useActiveLayerHasSourceImage,
  useLayerFieldBinding
} from './use-layer-field-binding';

interface LayerTonePanelProps {
  /** Effective engine pin. Sketches have no stored pin, so the registry passes `ENGINE_VERSION`. */
  engineVersion: string;
  /** `engineSupportsTone(engineVersion)`, passed in so this panel stays free of engine imports. */
  toneReady: boolean;
}

const selectTriggerClass = 'h-11 w-full text-base';

export function LayerTonePanel({ engineVersion, toneReady }: LayerTonePanelProps) {
  const hasImage = useActiveLayerHasSourceImage();
  const activeLayer = useActiveLayer();
  const toneBinding = useLayerFieldBinding('tone');
  const { setValue } = useFormContext<SketchDraft>();

  // Tone needs a sampled image. Keep the whole panel out of the stack when there is none.
  if (!hasImage) {
    return null;
  }

  const tone = toneBinding.value;

  const updateTone = (change: (next: SketchTone) => void) => {
    if (!tone) return;
    const next = structuredClone(tone);
    change(next);
    toneBinding.onChange(next);
  };

  const setEnabled = (enabled: boolean) => {
    if (!activeLayer) return;
    const next = structuredClone(activeLayer);
    setSketchLayerTone(next, enabled);
    setValue(`layers.${toneBinding.layerIndex}`, next, { shouldDirty: true, shouldTouch: true });
  };

  const preset: TonePreset | 'custom' = tone ? tonePresetOf(tone) : 'shadows';
  const match = tone?.when.match;
  const hueMatch = match?.type === 'channel' && match.channel === 'oklch-h' ? match : null;
  const targets = tone?.targets ?? ['fill'];
  const amount = Number(tone?.amount);
  const sliderAmount = Number.isFinite(amount) ? Math.min(1, Math.max(-1, amount)) : -0.2;

  return (
    <ListDesignPanel title="Tone">
      <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <input
            type="checkbox"
            className="size-4 rounded border border-input"
            checked={tone !== undefined}
            disabled={!toneReady}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Enable tone
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">Engine {engineVersion}</span>
      </label>

      {!toneReady ? (
        <p className="text-xs text-muted-foreground">
          Tone needs engine 2.3.0 or later. This preview is on {engineVersion}; no pin was changed.
        </p>
      ) : null}

      {tone ? (
        <fieldset
          disabled={!toneReady}
          className={`m-0 flex min-w-0 flex-col gap-3 border-0 p-0 ${toneReady ? '' : 'opacity-60'}`}
        >
          <legend className="sr-only">Tone settings</legend>
          <SidebarSelectField
            id="layer-tone-condition"
            label="Condition"
            value={preset}
            onValueChange={(value) => {
              if (value === 'custom') return;
              updateTone((next) => setTonePresetOn(next, value as TonePreset));
            }}
            options={[
              ...TONE_PRESETS.map((entry) => ({ value: entry.value, label: entry.label })),
              ...(preset === 'custom' ? [{ value: 'custom', label: 'Custom condition' }] : [])
            ]}
            triggerClassName={selectTriggerClass}
          />

          {hueMatch ? (
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <SidebarNumberField
                id="layer-tone-hue-min"
                label="Hue min"
                value={Number(hueMatch.min)}
                onValueChange={(value) => updateTone((next) => setToneHueRangeOn(next, 'min', value))}
                className="min-w-0"
                inputProps={{ type: 'number', min: 0, max: 360, step: 1 }}
              />
              <SidebarNumberField
                id="layer-tone-hue-max"
                label="Hue max"
                value={Number(hueMatch.max)}
                onValueChange={(value) => updateTone((next) => setToneHueRangeOn(next, 'max', value))}
                className="min-w-0"
                inputProps={{ type: 'number', min: 0, max: 360, step: 1 }}
              />
            </div>
          ) : null}

          <fieldset className="m-0 grid min-w-0 grid-cols-2 gap-2 border-0 p-0">
            <legend className="mb-1 font-medium text-sm">Targets</legend>
            {(['fill', 'stroke'] as const).map((target: ToneTarget) => {
              const active = targets.includes(target);
              return (
                <label
                  key={target}
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-input px-2.5 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 rounded border border-input"
                    checked={active}
                    disabled={active && targets.length <= 1}
                    onChange={(event) =>
                      updateTone((next) => setToneTargetOn(next, target, event.target.checked))
                    }
                  />
                  {target}
                </label>
              );
            })}
          </fieldset>

          <SidebarSelectField
            id="layer-tone-mode"
            label="Mode"
            value={tone.mode ?? 'shift'}
            onValueChange={(value) => updateTone((next) => setToneModeOn(next, value as ToneMode))}
            options={[
              { value: 'shift', label: 'shift' },
              { value: 'proportional', label: 'proportional' }
            ]}
            triggerClassName={selectTriggerClass}
          />

          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-sm">Amount</span>
              <span className="w-14 shrink-0 text-right font-mono text-xs tabular-nums">
                {sliderAmount.toFixed(2)}
              </span>
            </div>
            <Slider
              min={-1}
              max={1}
              step={0.01}
              value={sliderAmount}
              aria-label="Tone amount"
              className="w-full cursor-pointer accent-foreground"
              onChange={(event) => updateTone((next) => setToneAmountOn(next, event.target.valueAsNumber))}
            />
          </div>
        </fieldset>
      ) : (
        <p className="text-xs text-muted-foreground">
          Enable tone to shift fill or stroke lightness where the image matches a condition.
        </p>
      )}
    </ListDesignPanel>
  );
}
