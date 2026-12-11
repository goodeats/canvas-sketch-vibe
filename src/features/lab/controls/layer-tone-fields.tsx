import {
  engineSupportsTone,
  setTone,
  setToneAmount,
  setToneHueRange,
  setToneMode,
  setTonePreset,
  setToneTarget,
  TONE_PRESETS,
  type ToneMode,
  type TonePreset,
  type ToneTarget,
  tonePresetOf
} from '../lab-draft';
import { Field, messagesFor, NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerToneFields({
  prefix,
  layer,
  engineVersion,
  issues,
  edit
}: LayerGroupProps & { engineVersion: string }) {
  const image = layer.designs.image;
  if (!image) return null;

  const tone = layer.designs.tone;
  const toneReady = engineSupportsTone(engineVersion);
  const tonePath = `${prefix}.designs.tone`;
  const toneMatch = tone?.when.match;
  const tonePreset: TonePreset | 'custom' = tone ? tonePresetOf(tone) : 'shadows';
  const toneHue = toneMatch?.type === 'channel' && toneMatch.channel === 'oklch-h';
  const targets = tone?.targets ?? ['fill'];
  const amount = Number(tone?.amount);

  return (
    <section
      className="flex min-w-0 flex-col gap-3 rounded-lg border p-3"
      aria-label="Tone"
      data-lab-path={`${prefix}.designs.tone`}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h4 className="font-medium text-sm">Tone</h4>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 rounded border border-input"
            checked={tone !== undefined}
            disabled={!toneReady}
            onChange={(event) => edit((next) => setTone(next, event.target.checked))}
          />
          Enable tone
        </label>
      </div>
      {!toneReady ? (
        <p className="text-muted-foreground text-sm">
          Tone needs engine 2.3.0 or later. Switch the Engine dropdown above to edit it.
        </p>
      ) : null}
      {[tonePath, `${tonePath}.when`, `${tonePath}.when.match`].map((path) =>
        messagesFor(issues, path).map((message) => (
          <p key={`${path}:${message}`} role="alert" className="text-destructive text-sm">
            {message}
          </p>
        ))
      )}
      {tone ? (
        <fieldset
          disabled={!toneReady}
          className={`flex min-w-0 flex-col gap-3 ${toneReady ? '' : 'opacity-60'}`}
        >
          <legend className="sr-only">Tone settings</legend>
          <SelectField
            label="Condition"
            path={`${tonePath}.when.match.type`}
            value={tonePreset}
            issues={issues}
            options={[
              ...TONE_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
              ...(tonePreset === 'custom' ? [{ value: 'custom', label: 'Custom condition' }] : [])
            ]}
            onChange={(value) => {
              if (value === 'custom') return;
              edit((next) => setTonePreset(next, value as TonePreset));
            }}
          />
          {toneHue && toneMatch?.type === 'channel' ? (
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <NumberField
                label="Hue min"
                path={`${tonePath}.when.match.min`}
                value={toneMatch.min}
                issues={issues}
                onChange={(value) => edit((next) => setToneHueRange(next, 'min', value))}
              />
              <NumberField
                label="Hue max"
                path={`${tonePath}.when.match.max`}
                value={toneMatch.max}
                issues={issues}
                onChange={(value) => edit((next) => setToneHueRange(next, 'max', value))}
              />
            </div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-medium text-sm">Targets</span>
            <fieldset className="m-0 grid min-w-0 grid-cols-2 gap-2 border-0 p-0">
              <legend className="sr-only">Tone targets</legend>
              {(['fill', 'stroke'] as const).map((target: ToneTarget) => {
                const active = targets.includes(target);
                return (
                  <label
                    key={target}
                    className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-input px-2.5 text-base"
                  >
                    <input
                      type="checkbox"
                      className="size-5 rounded border border-input"
                      checked={active}
                      disabled={active && targets.length <= 1}
                      onChange={(event) => edit((next) => setToneTarget(next, target, event.target.checked))}
                    />
                    {target}
                  </label>
                );
              })}
            </fieldset>
            {messagesFor(issues, `${tonePath}.targets`).map((message) => (
              <p key={message} role="alert" className="text-destructive text-sm">
                {message}
              </p>
            ))}
          </div>
          <SelectField
            label="Mode"
            path={`${tonePath}.mode`}
            value={tone.mode ?? 'shift'}
            issues={issues}
            options={[
              { value: 'shift', label: 'shift' },
              { value: 'proportional', label: 'proportional' }
            ]}
            onChange={(value) => edit((next) => setToneMode(next, value as ToneMode))}
          />
          <Field label="Amount" path={`${tonePath}.amount`} issues={issues}>
            {(id, invalid) => (
              <div className="flex min-w-0 items-center gap-3">
                <input
                  id={id}
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  className="min-h-11 min-w-0 flex-1 accent-foreground"
                  aria-invalid={invalid || undefined}
                  value={Number.isFinite(amount) ? Math.min(1, Math.max(-1, amount)) : 0}
                  onChange={(event) => edit((next) => setToneAmount(next, event.target.valueAsNumber))}
                />
                <span className="w-14 shrink-0 text-right font-mono text-sm tabular-nums">
                  {Number.isFinite(amount) ? amount.toFixed(2) : '0.00'}
                </span>
              </div>
            )}
          </Field>
        </fieldset>
      ) : (
        <p className="text-muted-foreground text-sm">
          Enable tone to shift fill or stroke lightness where the image matches a condition.
        </p>
      )}
    </section>
  );
}
