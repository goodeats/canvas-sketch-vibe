import { type ReactNode, useCallback, useRef } from 'react';
import {
  commitStackEntryFromView,
  type DesignStackKind,
  designStackIsEmpty,
  designStackSpec,
  engineSupportsDesignStack,
  ensureDesignStack,
  getDesignStack,
  hasDesignStack,
  layerViewForStackEntry,
  removeDesignStackEntry,
  type StackEntry,
  setPaintOpacity
} from '../lab-design-stacks';
import { DesignStackList } from './design-stack-list';
import { NumberField } from './field-helpers';
import type { EditLayer, LayerGroupProps } from './layer-group-props';

function paintOpacityAt(layer: LayerGroupProps['layer'], kind: 'fills' | 'strokes', index: number): number {
  const entry = getDesignStack(layer, kind)?.[index] as StackEntry | undefined;
  return typeof entry?.opacity === 'number' ? entry.opacity : 1;
}

const OPTIONAL_EMPTY_KINDS: DesignStackKind[] = ['images', 'tones', 'placements'];

/**
 * When the engine supports design stacks, wrap singular field editors in a
 * Figma-style stack list. Edits to the expanded entry write back into the list.
 */
export function StackedDesignFields({
  kind,
  engineVersion,
  prefix,
  layer,
  issues,
  edit,
  swatchHidden,
  onSwatchHiddenChange,
  renderSingular
}: LayerGroupProps & {
  kind: DesignStackKind;
  engineVersion: string;
  renderSingular: (props: LayerGroupProps) => ReactNode;
}) {
  const imagePicker = useRef<(() => void) | null>(null);
  const registerImagePicker = useCallback((open: (() => void) | null) => {
    imagePicker.current = open;
  }, []);

  if (!engineSupportsDesignStack(kind, engineVersion)) {
    return <>{renderSingular({ prefix, layer, issues, edit, swatchHidden, onSwatchHiddenChange })}</>;
  }

  const emptyOptional = OPTIONAL_EMPTY_KINDS.includes(kind) && designStackIsEmpty(layer, kind);
  const needsImagePicker = kind === 'images' && emptyOptional;

  return (
    <>
      <DesignStackList
        kind={kind}
        layer={layer}
        edit={edit}
        onAdd={needsImagePicker ? () => imagePicker.current?.() : undefined}
        renderEntry={(index, expanded) => {
          if (!expanded) return null;
          const viewLayer = hasDesignStack(layer, kind) ? layerViewForStackEntry(layer, kind, index) : layer;
          const stackEdit: EditLayer = (change) => {
            edit((next) => {
              if (!hasDesignStack(next, kind)) ensureDesignStack(next, kind);
              const view = layerViewForStackEntry(next, kind, index);
              change(view);
              if (kind === 'placements' && !view.designs.placement) {
                removeDesignStackEntry(next, kind, index);
                return;
              }
              commitStackEntryFromView(next, kind, index, view);
            });
          };
          return (
            <>
              {kind === 'fills' || kind === 'strokes' ? (
                <NumberField
                  label="Opacity"
                  path={`${prefix}.designs.${kind}.${index}.opacity`}
                  value={paintOpacityAt(layer, kind, index)}
                  issues={issues}
                  onChange={(value) =>
                    edit((next) => {
                      ensureDesignStack(next, kind);
                      const opacity = typeof value === 'number' ? value : Number(value);
                      setPaintOpacity(next, kind, index, Number.isFinite(opacity) ? opacity : 1);
                    })
                  }
                />
              ) : null}
              {renderSingular({
                prefix,
                layer: viewLayer,
                issues: issues.map((issue) => ({
                  ...issue,
                  path: issue.path.replace(
                    prefix + '.designs.' + kind + '.' + index + '.',
                    prefix + '.designs.' + designStackSpec(kind).singularKey + '.'
                  )
                })),
                edit: stackEdit,
                swatchHidden,
                onSwatchHiddenChange
              })}
            </>
          );
        }}
      />
      {emptyOptional
        ? renderSingular({
            prefix,
            layer,
            issues,
            edit,
            swatchHidden,
            onSwatchHiddenChange,
            registerImagePicker: needsImagePicker ? registerImagePicker : undefined
          })
        : null}
    </>
  );
}
