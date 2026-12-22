import { Button } from '@/components/ui/button';
import type { ToneCondition } from '../lab-draft';
import { SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PixelConditionFields } from './pixel-condition-fields';

type PlacementDraft = {
  when: ToneCondition;
  action?: 'skip' | 'retry';
  maxAttempts?: number | string;
  sample?: 'centroid' | 'vertices' | 'all';
};

function placementOf(layer: LayerGroupProps['layer']): PlacementDraft | undefined {
  const value = layer.designs.placement;
  if (typeof value !== 'object' || value === null) return undefined;
  return value as PlacementDraft;
}

export function LayerPlacementFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const image = layer.designs.image;
  if (!image) {
    return <p className="text-muted-foreground text-sm">Attach a PNG in Image to enable placement.</p>;
  }

  const placement = placementOf(layer);
  if (!placement) {
    return (
      <button
        type="button"
        className="min-h-11 rounded-lg border border-dashed px-3 text-left text-sm hover:bg-muted"
        onClick={() =>
          edit((next) => {
            next.designs.placement = {
              when: { match: { type: 'channel', channel: 'oklch-l', min: 0, max: 0.35 } },
              action: 'skip'
            };
          })
        }
      >
        Enable placement
      </button>
    );
  }

  return (
    <>
      <SelectField
        label="Action"
        path={`${prefix}.designs.placement.action`}
        value={placement.action ?? 'skip'}
        issues={issues}
        options={[
          { value: 'skip', label: 'skip' },
          { value: 'retry', label: 'retry' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = placementOf(next);
            if (!current) return;
            current.action = value as 'retry' | 'skip';
            if (value === 'skip') delete current.maxAttempts;
          })
        }
      />
      {placement.action === 'retry' && (
        <SelectField
          label="Max attempts"
          path={prefix + '.designs.placement.maxAttempts'}
          issues={issues}
          value={String(placement.maxAttempts ?? 4)}
          options={Array.from({ length: 16 }, (_, index) => ({
            value: String(index + 1),
            label: String(index + 1)
          }))}
          onChange={(value) =>
            edit((next) => {
              const current = placementOf(next);
              if (current) current.maxAttempts = Number(value);
            })
          }
        />
      )}
      <SelectField
        label="Sample"
        path={`${prefix}.designs.placement.sample`}
        value={placement.sample ?? 'centroid'}
        issues={issues}
        options={[
          { value: 'centroid', label: 'centroid' },
          { value: 'vertices', label: 'vertices' },
          { value: 'all', label: 'all' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = placementOf(next);
            if (!current) return;
            if (value === 'centroid') {
              const { sample: _sample, ...rest } = current;
              next.designs.placement = rest;
            } else {
              next.designs.placement = {
                ...current,
                sample: value as 'vertices' | 'all'
              };
            }
          })
        }
      />
      <PixelConditionFields
        when={placement.when ?? {}}
        path={prefix + '.designs.placement.when'}
        issues={issues}
        onChange={(when) =>
          edit((next) => {
            const current = placementOf(next);
            if (current) current.when = when;
          })
        }
      />
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() =>
          edit((next) => {
            delete next.designs.placement;
          })
        }
      >
        Remove placement
      </Button>
    </>
  );
}
