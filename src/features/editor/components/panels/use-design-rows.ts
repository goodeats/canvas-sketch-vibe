import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import {
  createDesignRow,
  duplicateDesignRow,
  createSeedDesignRow,
  mergeLayerDesignRowsGroup,
  mergeSketchParams,
  pickLayerParamGroup,
  reorderDesignRows,
  resolveActiveDesignRow,
  resolveLayerParams,
  type LayerParamGroup,
  type SketchDesignRow,
  type SketchDraft
} from '@shared/sketch';
import { applyLayerGroupOverride } from '@shared/sketch';
import { ensureLayerGroupOverride, useActiveLayerIndex, useLayerGroupOverridden } from './use-layer-group-params-prefix';

export type DesignRowsPath = 'designRows' | `layers.${number}.designRows`;
export type DesignRowParamsPath =
  | `designRows.${LayerParamGroup}.${number}.params`
  | `layers.${number}.designRows.${LayerParamGroup}.${number}.params`;

export interface DesignRowContext {
  row: SketchDesignRow;
  rowIndex: number;
  rowCount: number;
  paramsPrefix: DesignRowParamsPath;
  isActiveForRender: boolean;
  selected: boolean;
  onSelect: () => void;
  onVisibleChange: (visible: boolean) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
}

export function useDesignRowsPath(group: LayerParamGroup): DesignRowsPath {
  const { watch } = useFormContext<SketchDraft>();
  const layerIndex = useActiveLayerIndex();
  const layerCount = watch('layers')?.length ?? 0;
  const isOverridden = useLayerGroupOverridden(group);

  if (layerCount > 1) {
    return `layers.${layerIndex}.designRows`;
  }

  return isOverridden ? `layers.${layerIndex}.designRows` : 'designRows';
}

export function useDesignRows(group: LayerParamGroup) {
  const { watch, getValues, setValue } = useFormContext<SketchDraft>();
  const designRowsPath = useDesignRowsPath(group);
  const layerIndex = useActiveLayerIndex();
  const layerCount = watch('layers')?.length ?? 0;
  const sketchType = watch('type');
  const sketchParams = watch('params');
  const sketchDesignRows = watch('designRows');
  const designRows = watch(designRowsPath);
  const layer = watch(`layers.${layerIndex}`);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRowId(null);
  }, [layerIndex]);

  const fallbackParams = useMemo(() => {
    if (layer) {
      return resolveLayerParams(sketchType, sketchParams, layer, sketchDesignRows);
    }

    return mergeSketchParams(sketchType, sketchParams);
  }, [layer, sketchDesignRows, sketchParams, sketchType]);

  const rowsPath = `${designRowsPath}.${group}` as const;
  const storedRows = designRows?.[group];

  useLayoutEffect(() => {
    if (storedRows?.length) {
      return;
    }

    const draft = getValues();
    const type = draft.type;
    const sketchGroupRows = draft.designRows?.[group];

    if (designRowsPath.startsWith('layers.')) {
      const layerMatch = designRowsPath.match(/^layers\.(\d+)\.designRows$/);
      const layerIdx = layerMatch ? Number(layerMatch[1]) : layerIndex;
      const currentLayer = draft.layers?.[layerIdx];
      if (!currentLayer) {
        return;
      }

      const fallback = resolveLayerParams(type, draft.params, currentLayer, draft.designRows);
      const seeded =
        layerCount > 1 && sketchGroupRows?.length
          ? structuredClone(sketchGroupRows)
          : [createSeedDesignRow(group, type, fallback)];

      // Write only this group's rows so parallel panel effects cannot clobber each other.
      setValue(rowsPath, seeded, { shouldDirty: false });

      if (layerCount > 1 && !currentLayer.overrides?.[group]) {
        const withRows = {
          ...currentLayer,
          designRows: mergeLayerDesignRowsGroup(currentLayer.designRows, group, seeded)
        };
        const overrideState = applyLayerGroupOverride(type, draft.params, withRows, group, true);
        if (overrideState.overrides) {
          setValue(`layers.${layerIdx}.overrides`, overrideState.overrides, { shouldDirty: false });
        }
        if (overrideState.params) {
          setValue(`layers.${layerIdx}.params`, overrideState.params, { shouldDirty: false });
        }
      }
      return;
    }

    const fallback = mergeSketchParams(type, draft.params);
    const seeded =
      sketchGroupRows?.length
        ? structuredClone(sketchGroupRows)
        : [createSeedDesignRow(group, type, fallback)];

    setValue(rowsPath, seeded, { shouldDirty: false });
  }, [designRowsPath, getValues, group, layerCount, layerIndex, rowsPath, setValue, storedRows?.length]);

  const rows = storedRows ?? [];
  const activeRenderRow = resolveActiveDesignRow(rows);
  const selectedRowIdResolved = selectedRowId ?? activeRenderRow?.id ?? rows[0]?.id ?? null;

  const setRows = useCallback(
    (nextRows: SketchDesignRow[]) => {
      if (layerCount > 1) {
        ensureLayerGroupOverride(getValues, setValue, layerIndex, group);
      }
      setValue(rowsPath, nextRows, { shouldDirty: true });
    },
    [getValues, group, layerCount, layerIndex, rowsPath, setValue]
  );

  const addRow = useCallback(() => {
    const currentRows = getValues(rowsPath) ?? [];
    const source = resolveActiveDesignRow(currentRows) ?? currentRows[currentRows.length - 1];
    const seedParams = source
      ? source.params
      : pickLayerParamGroup(fallbackParams, group);
    const nextRow = createDesignRow(seedParams);
    setRows([...currentRows, nextRow]);
    setSelectedRowId(nextRow.id);
  }, [fallbackParams, getValues, group, rowsPath, setRows]);

  const rowContexts: DesignRowContext[] = rows.map((row, rowIndex) => ({
    row,
    rowIndex,
    rowCount: rows.length,
    paramsPrefix: `${designRowsPath}.${group}.${rowIndex}.params` as DesignRowParamsPath,
    isActiveForRender: activeRenderRow?.id === row.id,
    selected: selectedRowIdResolved === row.id,
    onSelect: () => setSelectedRowId(row.id),
    onVisibleChange: (visible: boolean) => {
      setRows(rows.map((item, index) => (index === rowIndex ? { ...item, visible } : item)));
    },
    onMoveUp: () => setRows(reorderDesignRows(rows, rowIndex, 'up')),
    onMoveDown: () => setRows(reorderDesignRows(rows, rowIndex, 'down')),
    onDuplicate: () => {
      const nextRow = duplicateDesignRow(row);
      const nextRows = [...rows];
      nextRows.splice(rowIndex + 1, 0, nextRow);
      setRows(nextRows);
      setSelectedRowId(nextRow.id);
    },
    onDelete: () => {
      if (rows.length <= 1) {
        return;
      }

      const nextRows = rows.filter((_, index) => index !== rowIndex);
      setRows(nextRows);
      if (selectedRowIdResolved === row.id) {
        setSelectedRowId(resolveActiveDesignRow(nextRows)?.id ?? nextRows[0]?.id ?? null);
      }
    },
    canMoveUp: rowIndex > 0,
    canMoveDown: rowIndex < rows.length - 1,
    canDelete: rows.length > 1
  }));

  return {
    rows,
    rowContexts,
    addRow,
    isReady: rows.length > 0
  };
}
