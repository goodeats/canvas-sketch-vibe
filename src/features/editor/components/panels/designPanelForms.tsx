import type { ReactNode } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import type { SketchListItem } from '@shared/sketch';
import { designGroupLabel, visibleFillFields, visibleLayoutFields, visibleRotateFields, visibleSizeFields, visibleStrokeFields } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BackgroundDesignPanel,
  BasisSelectInline,
  FILL_BASIS_OPTIONS,
  FrameDesignPanel,
  LAYOUT_STYLE_OPTIONS,
  LINE_BASIS_OPTIONS,
  LINE_FORMAT_OPTIONS,
  PLACEMENT_MODE_OPTIONS,
  ROTATE_BASIS_GROUPS,
  RotationListField,
  SIZE_BASIS_OPTIONS,
  SIZE_FORMAT_OPTIONS,
  STROKE_BASIS_OPTIONS,
  SidebarNumberField,
  SidebarPanelPopover,
  SidebarPanelRow,
  SidebarColorField,
  SidebarPercentField,
  SidebarPercentSlider,
  SidebarSelectField
} from '@/components/sidebar';
import { DesignRowChrome, DesignRowsListPanel, type DesignRowContentProps } from './DesignRowsListPanel';
import { FrameExportPopover } from './FrameExportPopover';
import { useParamBindings } from './useParamBinding';

interface LayerDesignPanelFormProps {
  paramsPrefix: import('./useParamBinding').ParamsPath;
  inheritToggle?: ReactNode;
}

function isMultiRow(context: DesignRowContentProps['context']): boolean {
  return context.rowCount > 1;
}

function FillDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'fillBasis', 'fillColor', 'opacityMin', 'opacityMax');
  const { definedColor } = visibleFillFields({ fillBasis: p.fillBasis.value });

  return (
    <DesignRowChrome
      group="fill"
      context={context}
      inline={(
        <BasisSelectInline
          title="Fill"
          basis={p.fillBasis.value}
          onBasisChange={p.fillBasis.onChange}
          basisOptions={FILL_BASIS_OPTIONS}
          fullWidth={isMultiRow(context)}
        />
      )}
      popover={(
        <SidebarPanelPopover title={designGroupLabel('fill', context.rowIndex)}>
          {definedColor ? (
            <SidebarColorField
              id={`sidebar-fill-color-${context.row.id}`}
              label="Defined color"
              value={p.fillColor.value}
              onValueChange={p.fillColor.onChange}
            />
          ) : null}
          <SidebarNumberField
            id={`sidebar-fill-opacity-min-${context.row.id}`}
            label="Opacity min"
            value={p.opacityMin.value}
            onValueChange={p.opacityMin.onChange}
            inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
          />
          <SidebarNumberField
            id={`sidebar-fill-opacity-max-${context.row.id}`}
            label="Opacity max"
            value={p.opacityMax.value}
            onValueChange={p.opacityMax.onChange}
            inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
          />
        </SidebarPanelPopover>
      )}
    />
  );
}

function StrokeDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'strokeBasis', 'strokeColor');
  const { definedColor } = visibleStrokeFields({ strokeBasis: p.strokeBasis.value });

  return (
    <DesignRowChrome
      group="stroke"
      context={context}
      inline={(
        <BasisSelectInline
          title="Stroke"
          basis={p.strokeBasis.value}
          onBasisChange={p.strokeBasis.onChange}
          basisOptions={STROKE_BASIS_OPTIONS}
          fullWidth={isMultiRow(context)}
        />
      )}
      popover={definedColor ? (
        <SidebarPanelPopover title={designGroupLabel('stroke', context.rowIndex)}>
          <SidebarColorField
            id={`sidebar-stroke-color-${context.row.id}`}
            label="Defined color"
            value={p.strokeColor.value}
            onValueChange={p.strokeColor.onChange}
          />
        </SidebarPanelPopover>
      ) : undefined}
    />
  );
}

function SizeDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'sizeFormat', 'sizeBasis', 'sizeMin', 'sizeMax', 'spread');
  const { isPercent, unit } = visibleSizeFields({ sizeFormat: p.sizeFormat.value });

  return (
    <DesignRowChrome
      group="size"
      context={context}
      inline={
        isPercent ? (
          <SidebarPanelRow className="w-full gap-2">
            <SidebarPercentField
              id={`sidebar-size-min-${context.row.id}`}
              label={`Min (${unit})`}
              value={p.sizeMin.value}
              onValueChange={p.sizeMin.onChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              min={0.01}
              max={100}
              step={0.1}
            />
            <SidebarPercentField
              id={`sidebar-size-max-${context.row.id}`}
              label={`Max (${unit})`}
              value={p.sizeMax.value}
              onValueChange={p.sizeMax.onChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              min={0.01}
              max={100}
              step={0.1}
            />
          </SidebarPanelRow>
        ) : (
          <SidebarPanelRow className="w-full gap-2">
            <SidebarNumberField
              id={`sidebar-size-min-${context.row.id}`}
              label={`Min (${unit})`}
              value={p.sizeMin.value}
              onValueChange={p.sizeMin.onChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
            <SidebarNumberField
              id={`sidebar-size-max-${context.row.id}`}
              label={`Max (${unit})`}
              value={p.sizeMax.value}
              onValueChange={p.sizeMax.onChange}
              compact
              className="min-w-0 flex-1"
              inputClassName="w-full"
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
          </SidebarPanelRow>
        )
      }
      popover={(
        <SidebarPanelPopover title={designGroupLabel('size', context.rowIndex)}>
          <SidebarSelectField
            id={`sidebar-size-format-${context.row.id}`}
            label="Format"
            value={p.sizeFormat.value}
            onValueChange={p.sizeFormat.onChange}
            options={SIZE_FORMAT_OPTIONS}
          />
          <SidebarSelectField
            id={`sidebar-size-basis-${context.row.id}`}
            label="Basis"
            value={p.sizeBasis.value}
            onValueChange={p.sizeBasis.onChange}
            options={SIZE_BASIS_OPTIONS}
          />
          {isPercent ? (
            <>
              <SidebarPercentSlider
                id={`sidebar-size-min-slider-${context.row.id}`}
                label={`Min (${unit})`}
                value={p.sizeMin.value}
                onValueChange={p.sizeMin.onChange}
                min={0.01}
                max={100}
                step={0.1}
              />
              <SidebarPercentSlider
                id={`sidebar-size-max-slider-${context.row.id}`}
                label={`Max (${unit})`}
                value={p.sizeMax.value}
                onValueChange={p.sizeMax.onChange}
                min={0.01}
                max={100}
                step={0.1}
              />
            </>
          ) : null}
          <SidebarNumberField
            id={`sidebar-size-spread-${context.row.id}`}
            label="Spread"
            value={p.spread.value}
            onValueChange={p.spread.onChange}
            inputProps={{ type: 'number', step: '0.01', min: 0.1 }}
          />
        </SidebarPanelPopover>
      )}
    />
  );
}

function LineDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'lineFormat', 'lineBasis', 'lineWidth');

  return (
    <DesignRowChrome
      group="line"
      context={context}
      inline={(
        <SidebarNumberField
          id={`sidebar-line-width-${context.row.id}`}
          label="Width (%)"
          value={p.lineWidth.value}
          onValueChange={p.lineWidth.onChange}
          compact
          className={isMultiRow(context) ? 'w-full' : 'min-w-0 flex-1'}
          inputClassName={isMultiRow(context) ? 'w-full' : undefined}
          inputProps={{ type: 'number', min: 0, step: 0.1 }}
        />
      )}
      popover={(
        <SidebarPanelPopover title={designGroupLabel('line', context.rowIndex)}>
          <SidebarSelectField
            id={`sidebar-line-format-${context.row.id}`}
            label="Format"
            value={p.lineFormat.value}
            onValueChange={p.lineFormat.onChange}
            options={LINE_FORMAT_OPTIONS}
          />
          <SidebarSelectField
            id={`sidebar-line-basis-${context.row.id}`}
            label="Basis"
            value={p.lineBasis.value}
            onValueChange={p.lineBasis.onChange}
            options={LINE_BASIS_OPTIONS}
          />
        </SidebarPanelPopover>
      )}
    />
  );
}

function RotateDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(
    context.paramsPrefix,
    'rotateBasis',
    'rotationValue',
    'rotationRange',
    'rotations',
    'tiltRange',
    'depthMin',
    'depthMax'
  );
  const { definedRotation, randomRotationRange, rotationsList } = visibleRotateFields({
    rotateBasis: p.rotateBasis.value
  });

  return (
    <DesignRowChrome
      group="rotate"
      context={context}
      inline={(
        <>
          <div className={isMultiRow(context) ? 'flex w-full flex-col gap-2' : 'flex w-full items-center gap-2'}>
            <BasisSelectInline
              title="Rotate"
              basis={p.rotateBasis.value}
              onBasisChange={p.rotateBasis.onChange}
              basisOptions={ROTATE_BASIS_GROUPS}
              fullWidth={isMultiRow(context)}
            />
            {definedRotation ? (
              <SidebarNumberField
                id={`sidebar-rotate-value-${context.row.id}`}
                label="°"
                value={p.rotationValue.value}
                onValueChange={p.rotationValue.onChange}
                compact
                className={isMultiRow(context) ? 'w-full' : undefined}
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {randomRotationRange ? (
              <SidebarNumberField
                id={`sidebar-rotate-range-${context.row.id}`}
                label="Max°"
                value={p.rotationRange.value}
                onValueChange={p.rotationRange.onChange}
                compact
                className={isMultiRow(context) ? 'w-full' : undefined}
                inputProps={{ type: 'number', min: 0, step: 1 }}
              />
            ) : null}
          </div>
          {rotationsList ? (
            <RotationListField compact rotations={p.rotations.value ?? []} onRotationsChange={p.rotations.onChange} />
          ) : null}
        </>
      )}
      popover={(
        <SidebarPanelPopover title={designGroupLabel('rotate', context.rowIndex)}>
          <SidebarNumberField
            id={`sidebar-rotate-tilt-${context.row.id}`}
            label="3D tilt max (°)"
            value={p.tiltRange.value}
            onValueChange={p.tiltRange.onChange}
            inputProps={{ type: 'number', min: 0, step: 1 }}
          />
          <SidebarNumberField
            id={`sidebar-rotate-depth-min-${context.row.id}`}
            label="Depth min"
            value={p.depthMin.value}
            onValueChange={p.depthMin.onChange}
          />
          <SidebarNumberField
            id={`sidebar-rotate-depth-max-${context.row.id}`}
            label="Depth max"
            value={p.depthMax.value}
            onValueChange={p.depthMax.onChange}
          />
        </SidebarPanelPopover>
      )}
    />
  );
}

function LayoutDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(
    context.paramsPrefix,
    'layoutStyle',
    'layoutRows',
    'layoutColumns',
    'triangleCount',
    'placementMode',
    'bandCount'
  );
  const { isGrid } = visibleLayoutFields({ layoutStyle: p.layoutStyle.value });

  return (
    <DesignRowChrome
      group="layout"
      context={context}
      inline={
        isGrid ? (
          <SidebarPanelRow className="w-full gap-2">
            <SidebarNumberField
              id={`sidebar-layout-rows-${context.row.id}`}
              label="Rows"
              value={p.layoutRows.value}
              onValueChange={p.layoutRows.onChange}
              compact
              className="min-w-0 flex-1"
              inputProps={{ type: 'number', min: 1 }}
            />
            <SidebarNumberField
              id={`sidebar-layout-cols-${context.row.id}`}
              label="Cols"
              value={p.layoutColumns.value}
              onValueChange={p.layoutColumns.onChange}
              compact
              className="min-w-0 flex-1"
              inputProps={{ type: 'number', min: 1 }}
            />
          </SidebarPanelRow>
        ) : (
          <SidebarNumberField
            id={`sidebar-layout-count-${context.row.id}`}
            label="Count"
            value={p.triangleCount.value}
            onValueChange={p.triangleCount.onChange}
            compact
            className={isMultiRow(context) ? 'w-full' : 'min-w-0 flex-1'}
            inputClassName={isMultiRow(context) ? 'w-full' : undefined}
            inputProps={{ type: 'number', min: 1 }}
          />
        )
      }
      popover={(
        <SidebarPanelPopover title={designGroupLabel('layout', context.rowIndex)}>
          <SidebarSelectField
            id={`sidebar-layout-style-${context.row.id}`}
            label="Style"
            value={p.layoutStyle.value}
            onValueChange={p.layoutStyle.onChange}
            options={LAYOUT_STYLE_OPTIONS}
          />
          <SidebarSelectField
            id={`sidebar-layout-placement-${context.row.id}`}
            label="Placement"
            value={p.placementMode.value}
            onValueChange={p.placementMode.onChange}
            options={PLACEMENT_MODE_OPTIONS}
          />
          <SidebarNumberField
            id={`sidebar-layout-band-count-${context.row.id}`}
            label="Band count"
            value={p.bandCount.value}
            onValueChange={p.bandCount.onChange}
            inputProps={{ type: 'number', min: 1 }}
          />
        </SidebarPanelPopover>
      )}
    />
  );
}

function PaletteDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'palette');
  const palette = p.palette.value ?? [];

  return (
    <DesignRowChrome
      group="palette"
      context={context}
      inline={(
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {palette.slice(0, 6).map((color) => (
            <span
              key={color}
              aria-hidden
              className="size-3.5 rounded-full ring-1 ring-white/15"
              style={{ backgroundColor: color }}
            />
          ))}
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {palette.length} {palette.length === 1 ? 'color' : 'colors'}
          </span>
        </div>
      )}
      popover={(
        <SidebarPanelPopover title={designGroupLabel('palette', context.rowIndex)} className="w-72">
          <div className="space-y-2">
            {palette.map((color, index) => (
              <div key={`${index}-${color}`} className="flex items-center gap-2">
                <Input
                  type="color"
                  aria-label={`Palette color ${index + 1}`}
                  className="h-8 w-10 shrink-0 px-1"
                  value={color}
                  onChange={(event) => {
                    const next = [...palette];
                    next[index] = event.target.value;
                    p.palette.onChange(next);
                  }}
                />
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{color}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove palette color ${index + 1}`}
                  disabled={palette.length <= 1}
                  onClick={() => p.palette.onChange(palette.filter((_, itemIndex) => itemIndex !== index))}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2 w-fit"
            onClick={() => p.palette.onChange([...palette, '#ffffff'])}
          >
            <PlusIcon data-icon="inline-start" />
            Add color
          </Button>
        </SidebarPanelPopover>
      )}
    />
  );
}

export function FillDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="fill" title="Fill" inheritToggle={inheritToggle} RowComponent={FillDesignRow} />;
}

export function StrokeDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="stroke" title="Stroke" inheritToggle={inheritToggle} RowComponent={StrokeDesignRow} />;
}

export function SizeDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="size" title="Size" inheritToggle={inheritToggle} RowComponent={SizeDesignRow} />;
}

export function LineDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="line" title="Line" inheritToggle={inheritToggle} RowComponent={LineDesignRow} />;
}

export function RotateDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="rotate" title="Rotate" inheritToggle={inheritToggle} RowComponent={RotateDesignRow} />;
}

export function LayoutDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="layout" title="Layout" inheritToggle={inheritToggle} RowComponent={LayoutDesignRow} />;
}

export function FrameDesignPanelForm({ persistedSketch }: { persistedSketch: SketchListItem | null }) {
  const p = useParamBindings('params', 'canvasWidth', 'canvasHeight');

  return (
    <FrameDesignPanel
      canvasWidth={p.canvasWidth.value}
      onCanvasWidthChange={p.canvasWidth.onChange}
      canvasHeight={p.canvasHeight.value}
      onCanvasHeightChange={p.canvasHeight.onChange}
      exportPopover={<FrameExportPopover persistedSketch={persistedSketch} />}
    />
  );
}

export function BackgroundDesignPanelForm({ isLayered }: { isLayered: boolean }) {
  const p = useParamBindings(
    'params',
    'backgroundTop',
    'backgroundBottom',
    'accentColor',
    'driftSpeed',
    'ambientLight',
    'keyLightIntensity',
    'fillLightIntensity',
    'fogNear',
    'fogFar'
  );

  return (
    <BackgroundDesignPanel
      backgroundTop={p.backgroundTop.value}
      onBackgroundTopChange={p.backgroundTop.onChange}
      backgroundBottom={p.backgroundBottom.value}
      onBackgroundBottomChange={p.backgroundBottom.onChange}
      accentColor={p.accentColor.value}
      onAccentColorChange={p.accentColor.onChange}
      showLayeredControls={isLayered}
      driftSpeed={p.driftSpeed.value}
      onDriftSpeedChange={p.driftSpeed.onChange}
      ambientLight={p.ambientLight.value}
      onAmbientLightChange={p.ambientLight.onChange}
      keyLightIntensity={p.keyLightIntensity.value}
      onKeyLightIntensityChange={p.keyLightIntensity.onChange}
      fillLightIntensity={p.fillLightIntensity.value}
      onFillLightIntensityChange={p.fillLightIntensity.onChange}
      fogNear={p.fogNear.value}
      onFogNearChange={p.fogNear.onChange}
      fogFar={p.fogFar.value}
      onFogFarChange={p.fogFar.onChange}
    />
  );
}

export function PaletteDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return <DesignRowsListPanel group="palette" title="Palette" inheritToggle={inheritToggle} RowComponent={PaletteDesignRow} />;
}
