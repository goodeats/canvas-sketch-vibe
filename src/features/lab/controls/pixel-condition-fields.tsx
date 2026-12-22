import type { ToneChannel, ToneCondition, ToneNumber } from '../lab-draft';
import { ColorField, NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

const channels: Record<ToneChannel, string> = {
  luminance: 'Luminance',
  'hsl-h': 'HSL hue',
  'hsl-s': 'HSL saturation',
  'hsl-l': 'HSL lightness',
  'oklch-l': 'OKLCH lightness',
  'oklch-c': 'OKLCH chroma',
  'oklch-h': 'OKLCH hue'
};
export function PixelConditionFields({
  when,
  path,
  issues,
  onChange
}: {
  when: ToneCondition;
  path: string;
  issues: LayerGroupProps['issues'];
  onChange: (when: ToneCondition) => void;
}) {
  const match = when.match;
  const alpha = when.alpha as { min: ToneNumber; max: ToneNumber } | undefined;
  const hue = match?.type === 'channel' && match.channel.endsWith('-h');
  return (
    <>
      <SelectField
        label="Match"
        path={path + '.match.type'}
        issues={issues}
        value={match?.type ?? 'alpha'}
        options={[
          { value: 'channel', label: 'Channel' },
          { value: 'color', label: 'Color' },
          { value: 'alpha', label: 'Alpha only' }
        ]}
        onChange={(value) => {
          if (value === 'alpha') {
            const { match: _, ...rest } = when;
            onChange({ ...rest, alpha: alpha ?? { min: 0, max: 127 } });
          } else
            onChange({
              ...when,
              match:
                value === 'color'
                  ? { type: 'color', color: '#000000', tolerance: 0.1 }
                  : { type: 'channel', channel: 'oklch-l', min: 0, max: 0.35 }
            });
        }}
      />
      {match?.type === 'channel' && (
        <>
          <SelectField
            label="Channel"
            path={path + '.match.channel'}
            issues={issues}
            value={match.channel}
            options={Object.entries(channels).map(([value, label]) => ({ value, label }))}
            onChange={(value) => onChange({ ...when, match: { ...match, channel: value as ToneChannel } })}
            description={
              hue ? '0–360°. Reverse the bounds to cross 0°.' : match.channel === 'oklch-c' ? '0–0.5' : '0–1'
            }
          />
          <PairedField>
            {(['min', 'max'] as const).map((key) => (
              <NumberField
                key={key}
                label={hue ? 'Hue ' + key : key === 'min' ? 'Min' : 'Max'}
                path={path + '.match.' + key}
                issues={issues}
                value={match[key] ?? ''}
                onChange={(value) => onChange({ ...when, match: { ...match, [key]: value } })}
              />
            ))}
          </PairedField>
        </>
      )}
      {match?.type === 'color' && (
        <>
          <ColorField
            label="Match color"
            path={path + '.match.color'}
            issues={issues}
            value={match.color}
            onChange={(color) => onChange({ ...when, match: { ...match, color } })}
          />
          <NumberField
            label="Tolerance (0–1)"
            path={path + '.match.tolerance'}
            issues={issues}
            value={match.tolerance}
            onChange={(tolerance) => onChange({ ...when, match: { ...match, tolerance } })}
          />
        </>
      )}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          className="size-5"
          type="checkbox"
          checked={!!alpha}
          disabled={!match}
          onChange={(event) => {
            const next = { ...when };
            if (event.target.checked) next.alpha = { min: 0, max: 255 };
            else delete next.alpha;
            onChange(next);
          }}
        />
        Filter by alpha (0–255)
      </label>
      {alpha && (
        <PairedField>
          {(['min', 'max'] as const).map((key) => (
            <NumberField
              key={key}
              label={'Alpha ' + key}
              path={path + '.alpha.' + key}
              issues={issues}
              value={alpha[key]}
              onChange={(value) => onChange({ ...when, alpha: { ...alpha, [key]: value } })}
            />
          ))}
        </PairedField>
      )}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          className="size-5"
          type="checkbox"
          checked={when.invert ?? false}
          onChange={(event) => onChange({ ...when, invert: event.target.checked })}
        />
        Invert condition
      </label>
    </>
  );
}
