import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import {
  createDesignRow,
  duplicateDesignRow,
  createSeedDesignRow,
  mergeSketchParams,
  pickLayerParamGroup,
  reorderDesignRows,
  resolveActiveDesignRow,
  resolveLayerParams,
  type LayerParamGroup,
  type SketchDesignRow,
  type SketchDraft
} from '@shared/sketch';
import { useActiveLayerIndex, useLayerGroupOverridden } from './useLayerGroupParamsPrefix';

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
  const layerIndex = useActiveLayerIndex();
  const isOverridden = useLayerGroupOverridden(group);
  return isOverridden ? `layers.${layerIndex}.designRows` : 'designRows';
}

export function useDesignRows(group: LayerParamGroup) {
  const { watch, getValues, setValue } = useFormContext<SketchDraft>();
  const designRowsPath = useDesignRowsPath(group);
  const layerIndex = useActiveLayerIndex();
  const isOverridden = useLayerGroupOverridden(group);
  const sketchType = watch('type');
  const sketchParams = watch('params');
  const designRows = watch(designRowsPath);
  const layer = watch(`layers.${layerIndex}`);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const initKeyRef = useRef<string | null>(null);

  const fallbackParams = useMemo(() => {
    if (isOverridden && layer) {
      return resolveLayerParams(sketchType, sketchParams, layer);
    }

    return mergeSketchParams(sketchType, sketchParams);
  }, [isOverridden, layer, sketchParams, sketchType]);

  const rowsPath = `${designRowsPath}.${group}` as const;
  const storedRows = designRows?.[group];
  const initKey = `${rowsPath}:${sketchType}`;

  useLayoutEffect(() => {
    if (storedRows?.length) {
      initKeyRef.current = initKey;
      return;
    }

    if (initKeyRef.current === initKey) {
      return;
    }

    const seeded = [createSeedDesignRow(group, sketchType, fallbackParams)];
    setValue(rowsPath, seeded, { shouldDirty: false });
    initKeyRef.current = initKey;
  }, [fallbackParams, group, initKey, rowsPath, setValue, sketchType, storedRows?.length]);

  const rows = storedRows ?? [];
  const activeRenderRow = resolveActiveDesignRow(rows);
  const selectedRowIdResolved = selectedRowId ?? activeRenderRow?.id ?? rows[0]?.id ?? null;

  const setRows = useCallback(
    (nextRows: SketchDesignRow[]) => {
      setValue(rowsPath, nextRows, { shouldDirty: true });
    },
    [rowsPath, setValue]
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
