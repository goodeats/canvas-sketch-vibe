import {
  type FrameFormat,
  type FrameMode,
  frameDraft,
  frameMode,
  setFrameFormat,
  setFrameMode,
  setFrameNumber
} from '../lab-draft';
import { NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

const FRAME_FIELDS = ['x', 'y', 'width', 'height'] as const;

export function LayerFrameFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const mode = frameMode(layer);
  const frame = frameDraft(layer);
  return (
    <>
      <SelectField
        label="Frame"
        path={`${prefix}.frame`}
        value={mode}
        issues={issues}
        options={[
          { value: 'full', label: 'Full canvas' },
          { value: 'custom', label: 'Custom' }
        ]}
        onChange={(value) => edit((next) => setFrameMode(next, value as FrameMode))}
      />
      {frame ? (
        <>
          <PairedField>
            {FRAME_FIELDS.map((field) => (
              <NumberField
                key={field}
                label={`Frame ${field}`}
                path={`${prefix}.frame.${field}`}
                value={frame[field]}
                issues={issues}
                onChange={(value) => edit((next) => setFrameNumber(next, field, value))}
              />
            ))}
          </PairedField>
          <SelectField
            label="Frame units"
            path={`${prefix}.frame.format`}
            value={frame.format}
            issues={issues}
            options={[
              { value: 'percent', label: 'Percent' },
              { value: 'pixel', label: 'Pixel' }
            ]}
            onChange={(value) => edit((next) => setFrameFormat(next, value as FrameFormat))}
          />
        </>
      ) : null}
    </>
  );
}
