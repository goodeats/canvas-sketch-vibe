import { SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

type PlacementDraft = {
  when?: { match?: { type?: string; channel?: string; max?: number; min?: number }; invert?: boolean };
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
              when: { match: { type: 'channel', channel: 'oklch-l', max: 0.35 } },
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
            const current = placementOf(next) ?? {
              when: { match: { type: 'channel', channel: 'oklch-l', max: 0.35 } },
              action: 'skip' as const
            };
            next.designs.placement = {
              ...current,
              action: value as 'skip' | 'retry',
              ...(value === 'skip' ? { maxAttempts: undefined } : {})
            };
          })
        }
      />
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
    </>
  );
}
