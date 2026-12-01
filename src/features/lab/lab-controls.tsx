import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core';
import type { StoredRecipeOption } from '@shared/rolls/feed';
import type { LabIssue, LabPresetOption } from '@shared/rolls/lab';
import { ASPECT_PRESETS, type AspectPreset, aspectPresetFor, DEFAULT_ASPECT_PRESET } from '@shared/sketch';
import { Copy, Dices, Plus, Trash2 } from 'lucide-react';
import { type ChangeEvent, type ReactNode, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  blankLayer,
  blankRecipe,
  editRecipe,
  engineSupportsTone,
  type ImageFit,
  type LayerDraft,
  parseNumeric,
  pngFileError,
  type RecipeDraft,
  removeImage,
  setFillBasis,
  setImage,
  setImageFit,
  setLayoutStyle,
  setLineMode,
  setStrokeBasis,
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
} from './lab-draft';
import { SavedPaletteActions } from './saved-palette-actions';
import type { LayerPaletteSource } from './saved-palettes-client';

const controlClass =
  'h-11 min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30';

const FILL_BASES = [
  'none',
  'defined',
  'random',
  'palette-selected',
  'palette-random',
  'palette-loop',
  'palette-loop-reverse',
  'range',
  'match-stroke',
  'pixel'
] as const;

const STROKE_BASES = [
  'none',
  'defined',
  'random',
  'palette-selected',
  'palette-random',
  'palette-loop',
  'palette-loop-reverse',
  'range',
  'pixel'
] as const;

function useRowKeys(count: number): string[] {
  const keys = useRef<string[]>([]);
  if (keys.current.length < count) {
    keys.current = [
      ...keys.current,
      ...Array.from({ length: count - keys.current.length }, () => crypto.randomUUID())
    ];
  } else if (keys.current.length > count) {
    keys.current = keys.current.slice(0, count);
  }
  return keys.current;
}

function messagesFor(issues: LabIssue[], path: string, includeChildren = false): string[] {
  return issues
    .filter((issue) => issue.path === path || (includeChildren && issue.path.startsWith(`${path}.`)))
    .map((issue) => issue.message);
}

function Field({
  label,
  path,
  issues,
  includeChildren = false,
  children
}: {
  label: string;
  path: string;
  issues: LabIssue[];
  includeChildren?: boolean;
  children: (id: string, invalid: boolean) => ReactNode;
}) {
  const id = useId();
  const messages = messagesFor(issues, path, includeChildren);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id, messages.length > 0)}
      {messages.map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
    </div>
  );
}

function NumberField({
  label,
  path,
  value,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: number | string;
  issues: LabIssue[];
  onChange: (value: number | string) => void;
}) {
  return (
    <Field label={label} path={path} issues={issues}>
      {(id, invalid) => (
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalid || undefined}
          className="min-h-11 text-base"
          value={String(value)}
          onChange={(event) => onChange(parseNumeric(event.target.value))}
        />
      )}
    </Field>
  );
}

function SelectField({
  label,
  path,
  value,
  options,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: string;
  options: { value: string; label: string }[];
  issues: LabIssue[];
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} path={path} issues={issues}>
      {(id, invalid) => (
        <select
          id={id}
          className={controlClass}
          value={value}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

function ColorField({
  label,
  path,
  value,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: string;
  issues: LabIssue[];
  onChange: (value: string) => void;
}) {
  const swatch = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
  return (
    <Field label={label} path={path} issues={issues}>
      {(id, invalid) => (
        <div className="flex min-w-0 gap-2">
          <input
            type="color"
            aria-label={`${label} swatch`}
            className="size-11 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
            value={swatch}
            onChange={(event) => onChange(event.target.value)}
          />
          <Input
            id={id}
            autoComplete="off"
            aria-invalid={invalid || undefined}
            className="min-h-11 font-mono text-base"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </Field>
  );
}

function Swatches({
  label,
  path,
  colors,
  issues,
  addLabel,
  onChange
}: {
  label: string;
  path: string;
  colors: string[];
  issues: LabIssue[];
  addLabel: string;
  onChange: (colors: string[]) => void;
}) {
  const keys = useRowKeys(colors.length);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="font-medium text-sm">{label}</span>
      <ul className="flex flex-col gap-2">
        {colors.map((color, index) => (
          <li key={keys[index]} className="flex min-w-0 items-end gap-2 [&>div]:min-w-0 [&>div]:flex-1">
            <ColorField
              label={`${label} ${index + 1}`}
              path={`${path}.${index}`}
              value={color}
              issues={issues}
              onChange={(next) =>
                onChange(colors.map((item, itemIndex) => (itemIndex === index ? next : item)))
              }
            />
            <Button
              type="button"
              variant="outline"
              className="size-11 shrink-0"
              aria-label={`Remove ${label} ${index + 1}`}
              disabled={colors.length <= 1}
              onClick={() => onChange(colors.filter((_, itemIndex) => itemIndex !== index))}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => onChange([...colors, colors[colors.length - 1] ?? '#888888'])}
      >
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
}

function basisOptions(bases: readonly string[], current: string) {
  const values = bases.includes(current) ? bases : [...bases, current];
  return values.map((value) => ({ value, label: value }));
}

function LayerFields({
  layer,
  index,
  count,
  engineVersion,
  recipeName,
  issues,
  onChange,
  onRemove
}: {
  layer: LayerDraft;
  index: number;
  count: number;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  onChange: (layer: LayerDraft) => void;
  onRemove: () => void;
}) {
  const prefix = `layers.${index}`;
  const layout = layer.designs.layout;
  const fill = layer.designs.fill;
  const strokeBasis = layer.designs.stroke?.basis ?? 'none';
  const line = layer.designs.line;
  const width = line?.width ?? 1;
  const ranged = typeof width === 'object';
  const image = layer.designs.image;
  const imageUri = typeof image?.source?.uri === 'string' ? image.source.uri : null;
  const tone = layer.designs.tone;
  const toneReady = engineSupportsTone(engineVersion);
  const tonePath = `${prefix}.designs.tone`;
  const toneMatch = tone?.when.match;
  const tonePreset: TonePreset | 'custom' = tone ? tonePresetOf(tone) : 'shadows';
  const toneHue = toneMatch?.type === 'channel' && toneMatch.channel === 'oklch-h';
  const targets = tone?.targets ?? ['fill'];
  const amount = Number(tone?.amount);
  const [imageError, setImageError] = useState<string | null>(null);
  const [paletteSource, setPaletteSource] = useState<LayerPaletteSource | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const fillBases = image ? FILL_BASES : FILL_BASES.filter((basis) => basis !== 'pixel');
  const strokeBases = image ? STROKE_BASES : STROKE_BASES.filter((basis) => basis !== 'pixel');
  const edit = (change: (next: LayerDraft) => void) => {
    const next = structuredClone(layer);
    change(next);
    onChange(next);
  };

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const rejection = pngFileError(file);
    if (rejection) {
      setImageError(rejection);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setImageError('Could not read that PNG.');
        return;
      }
      const comma = reader.result.indexOf(',');
      if (comma < 0) {
        setImageError('Could not read that PNG.');
        return;
      }
      setImageError(null);
      const uri = `data:image/png;base64,${reader.result.slice(comma + 1)}`;
      edit((next) => setImage(next, uri, image?.fit ?? 'cover'));
    };
    reader.onerror = () => setImageError('Could not read that PNG.');
    reader.readAsDataURL(file);
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 border-t pt-4" aria-label={`Layer ${index + 1}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-sm">Layer {index + 1}</h3>
        <Button type="button" variant="outline" className="min-h-11" disabled={count <= 1} onClick={onRemove}>
          Remove layer
        </Button>
      </div>
      <Field label="Layer name" path={`${prefix}.name`} issues={issues}>
        {(id, invalid) => (
          <Input
            id={id}
            autoComplete="off"
            aria-invalid={invalid || undefined}
            className="min-h-11 text-base"
            value={layer.name ?? ''}
            onChange={(event) =>
              edit((next) => {
                if (event.target.value === '') delete next.name;
                else next.name = event.target.value;
              })
            }
          />
        )}
      </Field>
      <NumberField
        label="Opacity"
        path={`${prefix}.opacity`}
        value={layer.opacity ?? ''}
        issues={issues}
        onChange={(value) =>
          edit((next) => {
            if (value === '') delete next.opacity;
            else next.opacity = value;
          })
        }
      />
      <SelectField
        label="Blend"
        path={`${prefix}.blend`}
        value={layer.blend ?? ''}
        issues={issues}
        options={[
          { value: '', label: 'Default' },
          { value: 'normal', label: 'normal' },
          { value: 'multiply', label: 'multiply' },
          { value: 'screen', label: 'screen' }
        ]}
        onChange={(value) =>
          edit((next) => {
            if (value === '') delete next.blend;
            else next.blend = value as LayerDraft['blend'];
          })
        }
      />
      <SelectField
        label="Layout"
        path={`${prefix}.designs.layout.style`}
        value={layout.style}
        issues={issues}
        options={[
          { value: 'random', label: 'random' },
          { value: 'grid', label: 'grid' },
          { value: 'tessellate', label: 'tessellate' }
        ]}
        onChange={(value) => edit((next) => setLayoutStyle(next, value as 'random' | 'grid' | 'tessellate'))}
      />
      {layout.style === 'random' ? (
        <NumberField
          label="Count"
          path={`${prefix}.designs.layout.count`}
          value={layout.count}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              if (next.designs.layout.style === 'random') next.designs.layout.count = value;
            })
          }
        />
      ) : null}
      {layout.style === 'grid' ? (
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <NumberField
            label="Rows"
            path={`${prefix}.designs.layout.rows`}
            value={layout.rows}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style === 'grid') next.designs.layout.rows = value;
              })
            }
          />
          <NumberField
            label="Columns"
            path={`${prefix}.designs.layout.columns`}
            value={layout.columns}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style === 'grid') next.designs.layout.columns = value;
              })
            }
          />
        </div>
      ) : null}
      {layout.style === 'tessellate' ? (
        <NumberField
          label="Columns"
          path={`${prefix}.designs.layout.columns`}
          value={layout.columns}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              if (next.designs.layout.style === 'tessellate') next.designs.layout.columns = value;
            })
          }
        />
      ) : null}
      {messagesFor(issues, `${prefix}.designs.rotate`).map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <NumberField
          label="Size min"
          path={`${prefix}.designs.size.min`}
          value={layer.designs.size.min}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.size.min = value;
            })
          }
        />
        <NumberField
          label="Size max"
          path={`${prefix}.designs.size.max`}
          value={layer.designs.size.max}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.size.max = value;
            })
          }
        />
      </div>
      <SelectField
        label="Size format"
        path={`${prefix}.designs.size.format`}
        value={layer.designs.size.format ?? 'percent'}
        issues={issues}
        options={[
          { value: 'percent', label: 'percent' },
          { value: 'pixel', label: 'pixel' }
        ]}
        onChange={(value) =>
          edit((next) => {
            next.designs.size.format = value as 'percent' | 'pixel';
          })
        }
      />
      <SelectField
        label="Size basis"
        path={`${prefix}.designs.size.basis`}
        value={layer.designs.size.basis ?? 'canvas-width'}
        issues={issues}
        options={[
          { value: 'canvas-width', label: 'canvas-width' },
          { value: 'canvas-height', label: 'canvas-height' }
        ]}
        onChange={(value) =>
          edit((next) => {
            next.designs.size.basis = value as 'canvas-width' | 'canvas-height';
          })
        }
      />
      <Swatches
        label="Palette"
        addLabel="Add palette swatch"
        path={`${prefix}.designs.palette`}
        colors={layer.designs.palette}
        issues={issues}
        onChange={(colors) =>
          edit((next) => {
            next.designs.palette = colors;
          })
        }
      />
      <SavedPaletteActions
        colors={layer.designs.palette}
        layerIndex={index}
        recipeName={recipeName}
        source={paletteSource}
        onColors={(colors) =>
          edit((next) => {
            next.designs.palette = colors;
          })
        }
        onSource={setPaletteSource}
      />
      <section className="flex min-w-0 flex-col gap-2 rounded-lg border p-3" aria-label="Image">
        <h4 className="font-medium text-sm">Image</h4>
        <Field label="PNG" path={`${prefix}.designs.image`} issues={issues} includeChildren>
          {(id) => (
            <div className="flex min-w-0 flex-col gap-2">
              <input
                id={id}
                ref={imageInput}
                type="file"
                accept="image/png"
                className="sr-only"
                onChange={pickImage}
              />
              <div className="flex min-w-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1"
                  onClick={() => imageInput.current?.click()}
                >
                  <Plus />
                  {imageUri ? 'Replace PNG' : 'Attach PNG'}
                </Button>
                {imageUri ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      setImageError(null);
                      edit(removeImage);
                    }}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                ) : null}
              </div>
              {imageUri ? (
                <img
                  src={imageUri}
                  alt={`Layer ${index + 1} attachment thumbnail`}
                  className="size-16 rounded-lg border border-input object-cover"
                />
              ) : null}
            </div>
          )}
        </Field>
        {imageError ? (
          <p role="alert" className="text-destructive text-sm">
            {imageError}
          </p>
        ) : null}
        {image ? (
          <SelectField
            label="Image fit"
            path={`${prefix}.designs.image.fit`}
            value={image.fit ?? 'cover'}
            issues={issues}
            options={[
              { value: 'cover', label: 'cover' },
              { value: 'contain', label: 'contain' },
              { value: 'fill', label: 'fill' }
            ]}
            onChange={(value) => edit((next) => setImageFit(next, value as ImageFit))}
          />
        ) : null}
      </section>
      {image ? (
        <section className="flex min-w-0 flex-col gap-3 rounded-lg border p-3" aria-label="Tone">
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
                          onChange={(event) =>
                            edit((next) => setToneTarget(next, target, event.target.checked))
                          }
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
      ) : null}
      <SelectField
        label="Fill"
        path={`${prefix}.designs.fill.basis`}
        value={fill.basis}
        issues={issues}
        options={basisOptions(fillBases, fill.basis)}
        onChange={(value) => edit((next) => setFillBasis(next, value))}
      />
      {fill.basis === 'defined' ? (
        <ColorField
          label="Fill color"
          path={`${prefix}.designs.fill.color`}
          value={fill.color ?? ''}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.fill = { basis: 'defined', color: value };
            })
          }
        />
      ) : null}
      {fill.basis === 'range' ? (
        <div className="grid min-w-0 gap-2">
          <ColorField
            label="Fill from"
            path={`${prefix}.designs.fill.from`}
            value={fill.from ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.fill = { basis: 'range', from: value, to: next.designs.fill.to ?? '#ffffff' };
              })
            }
          />
          <ColorField
            label="Fill to"
            path={`${prefix}.designs.fill.to`}
            value={fill.to ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.fill = { basis: 'range', from: next.designs.fill.from ?? '#000000', to: value };
              })
            }
          />
        </div>
      ) : null}
      {fill.basis === 'match-stroke' ? (
        <Swatches
          label="Fill colors"
          addLabel="Add fill color"
          path={`${prefix}.designs.fill.colors`}
          colors={fill.colors ?? ['#000000']}
          issues={issues}
          onChange={(colors) =>
            edit((next) => {
              next.designs.fill = { basis: 'match-stroke', colors };
            })
          }
        />
      ) : null}
      <SelectField
        label="Stroke"
        path={`${prefix}.designs.stroke.basis`}
        value={strokeBasis}
        issues={issues}
        options={basisOptions(strokeBases, strokeBasis)}
        onChange={(value) => edit((next) => setStrokeBasis(next, value))}
      />
      {strokeBasis === 'defined' ? (
        <ColorField
          label="Stroke color"
          path={`${prefix}.designs.stroke.color`}
          value={layer.designs.stroke?.color ?? ''}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.stroke = { basis: 'defined', color: value };
            })
          }
        />
      ) : null}
      {strokeBasis === 'range' ? (
        <div className="grid min-w-0 gap-2">
          <ColorField
            label="Stroke from"
            path={`${prefix}.designs.stroke.from`}
            value={layer.designs.stroke?.from ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.stroke = {
                  basis: 'range',
                  from: value,
                  to: next.designs.stroke?.to ?? '#ffffff'
                };
              })
            }
          />
          <ColorField
            label="Stroke to"
            path={`${prefix}.designs.stroke.to`}
            value={layer.designs.stroke?.to ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.stroke = {
                  basis: 'range',
                  from: next.designs.stroke?.from ?? '#000000',
                  to: value
                };
              })
            }
          />
        </div>
      ) : null}
      <SelectField
        label="Line width"
        path={`${prefix}.designs.line.width`}
        value={ranged ? 'range' : 'fixed'}
        issues={issues}
        options={[
          { value: 'fixed', label: 'Fixed' },
          { value: 'range', label: 'Range' }
        ]}
        onChange={(value) => edit((next) => setLineMode(next, value as 'fixed' | 'range'))}
      />
      {ranged && typeof width === 'object' ? (
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <NumberField
            label="Line min"
            path={`${prefix}.designs.line.width.min`}
            value={width.min}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.line?.width;
                const max = typeof current === 'object' ? current.max : value;
                next.designs.line = {
                  width: { min: value, max },
                  format: next.designs.line?.format ?? 'pixel',
                  basis: next.designs.line?.basis ?? 'size'
                };
              })
            }
          />
          <NumberField
            label="Line max"
            path={`${prefix}.designs.line.width.max`}
            value={width.max}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.line?.width;
                const min = typeof current === 'object' ? current.min : value;
                next.designs.line = {
                  width: { min, max: value },
                  format: next.designs.line?.format ?? 'pixel',
                  basis: next.designs.line?.basis ?? 'size'
                };
              })
            }
          />
        </div>
      ) : (
        <NumberField
          label="Width"
          path={`${prefix}.designs.line.width`}
          value={width as number | string}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.line = {
                width: value,
                format: next.designs.line?.format ?? 'pixel',
                basis: next.designs.line?.basis ?? 'size'
              };
            })
          }
        />
      )}
      <SelectField
        label="Line format"
        path={`${prefix}.designs.line.format`}
        value={line?.format ?? 'pixel'}
        issues={issues}
        options={[
          { value: 'pixel', label: 'pixel' },
          { value: 'percent', label: 'percent' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = next.designs.line?.width ?? 1;
            next.designs.line = {
              width: current,
              format: value as 'percent' | 'pixel',
              basis: next.designs.line?.basis ?? 'size'
            };
          })
        }
      />
      <SelectField
        label="Line basis"
        path={`${prefix}.designs.line.basis`}
        value={line?.basis ?? 'size'}
        issues={issues}
        options={[
          { value: 'size', label: 'size' },
          { value: 'canvas-width', label: 'canvas-width' },
          { value: 'canvas-height', label: 'canvas-height' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = next.designs.line?.width ?? 1;
            next.designs.line = {
              width: current,
              format: next.designs.line?.format ?? 'pixel',
              basis: value as 'size' | 'canvas-width' | 'canvas-height'
            };
          })
        }
      />
    </section>
  );
}

function AspectPresets({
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

function OpenList({
  presets,
  recipes,
  onBlank
}: {
  presets: LabPresetOption[];
  recipes: StoredRecipeOption[];
  onBlank: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Choose a starting recipe or start blank. Nothing is saved until you say so.
      </p>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Start blank</h2>
        <Button type="button" variant="outline" className="min-h-11 justify-start" onClick={onBlank}>
          Blank {DEFAULT_ASPECT_PRESET.label} — {DEFAULT_ASPECT_PRESET.width}×{DEFAULT_ASPECT_PRESET.height}
        </Button>
      </section>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Presets</h2>
        {presets.map((preset) => (
          <Link
            key={preset.name}
            to={`/lab?preset=${encodeURIComponent(preset.name)}`}
            className="inline-flex min-h-11 min-w-0 items-center text-base underline"
          >
            Preset {preset.name}
          </Link>
        ))}
      </section>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Stored recipes</h2>
        {recipes.length === 0 ? (
          <p className="text-muted-foreground text-sm">No stored recipes yet.</p>
        ) : null}
        {recipes.map((recipe) => (
          <Link
            key={recipe.id}
            to={`/lab?recipe=${encodeURIComponent(recipe.name)}`}
            className="inline-flex min-h-11 min-w-0 items-center text-base underline"
          >
            Stored {recipe.name}
          </Link>
        ))}
      </section>
    </div>
  );
}

export function LabControls({
  recipe,
  seed,
  engineVersion,
  issues,
  error,
  saveError,
  pending,
  canSave,
  presets,
  recipes,
  onRecipe,
  onSeed,
  onEngine,
  onDice,
  onSave,
  onReroll
}: {
  recipe: RecipeDraft | null;
  seed: string;
  engineVersion: string;
  issues: LabIssue[];
  error: string | null;
  saveError: string | null;
  pending: boolean;
  canSave: boolean;
  presets: LabPresetOption[];
  recipes: StoredRecipeOption[];
  onRecipe: (recipe: RecipeDraft) => void;
  onSeed: (seed: string) => void;
  onEngine: (engineVersion: string) => void;
  onDice: () => void;
  onSave: () => void;
  onReroll: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const seedId = useId();
  const editing = recipe !== null;
  const layerKeys = useRowKeys(recipe?.layers.length ?? 0);

  return (
    <div className="lab-controls flex min-w-0 flex-col">
      {editing ? (
        <div className="sticky top-0 z-10 flex flex-col gap-3 border-b bg-background/95 p-3 backdrop-blur">
          <div className="flex gap-2">
            <Button type="button" className="min-h-11 flex-1" disabled={!canSave || pending} onClick={onSave}>
              Save as roll
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1"
              disabled={!canSave || pending}
              onClick={onReroll}
            >
              Re-roll
            </Button>
          </div>
          <div className="flex min-w-0 gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={seedId} className="sr-only">
                Seed
              </Label>
              <Input
                id={seedId}
                autoComplete="off"
                spellCheck={false}
                className="min-h-11 font-mono text-base tabular-nums"
                value={seed}
                onChange={(event) => onSeed(event.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="size-11"
              aria-label="New seed"
              onClick={onDice}
            >
              <Dices />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="size-11"
              aria-label="Copy seed"
              onClick={() => {
                void navigator.clipboard.writeText(seed).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1200);
                });
              }}
            >
              <Copy />
            </Button>
          </div>
          <p role="status" className="text-muted-foreground text-sm">
            {pending ? 'Saving…' : copied ? 'Seed copied.' : ''}
          </p>
          {saveError ? (
            <p role="alert" className="text-destructive text-sm">
              {saveError}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="max-h-24 overflow-auto whitespace-pre-wrap text-destructive text-sm">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-4 p-3 pb-8">
        {editing && recipe ? (
          <>
            <section className="flex min-w-0 flex-col gap-3" aria-label="Canvas">
              <h2 className="font-medium text-sm">Canvas</h2>
              <AspectPresets
                width={recipe.canvas.width}
                height={recipe.canvas.height}
                onPick={(aspect) =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.canvas.width = aspect.width;
                      draft.canvas.height = aspect.height;
                    })
                  )
                }
              />
              <Field label="Name" path="name" issues={issues}>
                {(id, invalid) => (
                  <Input
                    id={id}
                    autoComplete="off"
                    aria-invalid={invalid || undefined}
                    className="min-h-11 text-base"
                    value={recipe.name ?? ''}
                    onChange={(event) =>
                      onRecipe(
                        editRecipe(recipe, (draft) => {
                          if (event.target.value === '') delete draft.name;
                          else draft.name = event.target.value;
                        })
                      )
                    }
                  />
                )}
              </Field>
              <div className="grid min-w-0 grid-cols-2 gap-2">
                <NumberField
                  label="Canvas width"
                  path="canvas.width"
                  value={recipe.canvas.width}
                  issues={issues}
                  onChange={(value) =>
                    onRecipe(
                      editRecipe(recipe, (draft) => {
                        draft.canvas.width = value;
                      })
                    )
                  }
                />
                <NumberField
                  label="Canvas height"
                  path="canvas.height"
                  value={recipe.canvas.height}
                  issues={issues}
                  onChange={(value) =>
                    onRecipe(
                      editRecipe(recipe, (draft) => {
                        draft.canvas.height = value;
                      })
                    )
                  }
                />
              </div>
              <ColorField
                label="Background"
                path="canvas.background"
                value={recipe.canvas.background}
                issues={issues}
                onChange={(value) =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.canvas.background = value;
                    })
                  )
                }
              />
            </section>
            <SelectField
              label="Engine"
              path="engineVersion"
              value={engineVersion}
              issues={issues}
              options={RELEASED_ENGINE_VERSIONS.map((version) => ({ value: version, label: version }))}
              onChange={onEngine}
            />
            {recipe.layers.map((layer, index) => (
              <LayerFields
                key={layerKeys[index]}
                layer={layer}
                index={index}
                count={recipe.layers.length}
                engineVersion={engineVersion}
                recipeName={typeof recipe.name === 'string' ? recipe.name : null}
                issues={issues}
                onChange={(next) =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.layers[index] = next;
                    })
                  )
                }
                onRemove={() =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.layers.splice(index, 1);
                    })
                  )
                }
              />
            ))}
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={recipe.layers.length >= 8}
              onClick={() =>
                onRecipe(
                  editRecipe(recipe, (draft) => {
                    draft.layers.push(blankLayer());
                  })
                )
              }
            >
              <Plus />
              Add layer
            </Button>
          </>
        ) : null}
        <OpenList presets={presets} recipes={recipes} onBlank={() => onRecipe(blankRecipe())} />
      </div>
    </div>
  );
}
