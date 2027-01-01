import type { SketchListItem } from '@shared/sketch';
import {
  designGroupLabel,
  sketchColorToCss,
  visibleFillFields,
  visibleLayoutFields,
  visiblePaletteColors,
  visibleRotateFields,
  visibleSizeFields,
  visibleStrokeFields
} from '@shared/sketch';
import type { ReactNode } from 'react';
import {
  BackgroundDesignPanel,
  DesignRowColorValue,
  DesignRowNumberValue,
  DesignRowPopover,
  DesignRowSelect,
  FrameDesignPanel,
  fillBasisOptionsForLayer,
  LAYOUT_STYLE_OPTIONS,
  LINE_BASIS_OPTIONS,
  LINE_FORMAT_OPTIONS,
  PALETTE_EDITOR_POPOVER_CLASS,
  PaletteColorList,
  PaletteHeaderAddButton,
  PLACEMENT_MODE_OPTIONS,
  paletteAddColorAction,
  ROTATE_BASIS_GROUPS,
  RotationListField,
  SIZE_BASIS_OPTIONS,
  SIZE_FORMAT_OPTIONS,
  SidebarNumberField,
  SidebarPercentSlider,
  SidebarSelectField,
  strokeBasisOptionsForLayer
} from '@/components/sidebar';
import { SidebarOpacityField } from '@/components/sidebar/fields/sidebar-opacity-field';
import { DesignRowChrome, type DesignRowContentProps, DesignRowsListPanel } from './design-rows-list-panel';
import { FrameExportPopover } from './frame-export-popover';
import { useActiveLayerHasSourceImage } from './use-layer-field-binding';
import { useParamBindings } from './use-param-binding';

interface LayerDesignPanelFormProps {
  paramsPrefix: import('./use-param-binding').ParamsPath;
  inheritToggle?: ReactNode;
}

function FillDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'fillBasis', 'fillColor', 'opacityMin', 'opacityMax');
  const hasSourceImage = useActiveLayerHasSourceImage();
  const basisOptions = fillBasisOptionsForLayer(hasSourceImage);
  const { definedColor, opacityRange } = visibleFillFields({ fillBasis: p.fillBasis.value });
  const title = designGroupLabel('fill', context.rowIndex);
  const pixelNeedsImage = p.fillBasis.value === 'pixel' && !hasSourceImage;

  return (
    <DesignRowChrome
      context={context}
      primary={
        definedColor ? (
          <DesignRowColorValue
            id={`sidebar-fill-color-${context.row.id}`}
            value={p.fillColor.value}
            onValueChange={p.fillColor.onChange}
          />
        ) : (
          <DesignRowSelect
            id={`sidebar-fill-basis-${context.row.id}`}
            value={p.fillBasis.value}
            onValueChange={p.fillBasis.onChange}
            options={basisOptions}
            placeholder="Fill basis"
          />
        )
      }
      secondary={
        context.rowCount <= 1 && opacityRange ? (
          <SidebarOpacityField
            inline
            label="Opacity"
            id={`sidebar-fill-opacity-${context.row.id}`}
            value={p.opacityMin.value}
            onValueChange={p.opacityMin.onChange}
          />
        ) : undefined
      }
      popover={
        <DesignRowPopover title={title}>
          {definedColor ? (
            <SidebarSelectField
              id={`sidebar-fill-basis-pop-${context.row.id}`}
              label="Basis"
              value={p.fillBasis.value}
              onValueChange={p.fillBasis.onChange}
              options={basisOptions}
            />
          ) : null}
          {pixelNeedsImage ? (
            <p className="text-xs text-destructive">
              Upload a source image on the Image panel to use pixel fill.
            </p>
          ) : null}
          {opacityRange ? (
            <>
              <SidebarOpacityField
                id={`sidebar-fill-opacity-min-${context.row.id}`}
                label="Opacity min"
                value={p.opacityMin.value}
                onValueChange={p.opacityMin.onChange}
              />
              <SidebarOpacityField
                id={`sidebar-fill-opacity-max-${context.row.id}`}
                label="Opacity max"
                value={p.opacityMax.value}
                onValueChange={p.opacityMax.onChange}
              />
            </>
          ) : null}
        </DesignRowPopover>
      }
    />
  );
}

function StrokeDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'strokeBasis', 'strokeColor');
  const hasSourceImage = useActiveLayerHasSourceImage();
  const basisOptions = strokeBasisOptionsForLayer(hasSourceImage);
  const { definedColor } = visibleStrokeFields({ strokeBasis: p.strokeBasis.value });
  const title = designGroupLabel('stroke', context.rowIndex);
  const pixelNeedsImage = p.strokeBasis.value === 'pixel' && !hasSourceImage;

  return (
    <DesignRowChrome
      context={context}
      primary={
        definedColor ? (
          <DesignRowColorValue
            id={`sidebar-stroke-color-${context.row.id}`}
            value={p.strokeColor.value}
            onValueChange={p.strokeColor.onChange}
          />
        ) : (
          <DesignRowSelect
            id={`sidebar-stroke-basis-${context.row.id}`}
            value={p.strokeBasis.value}
            onValueChange={p.strokeBasis.onChange}
            options={basisOptions}
            placeholder="Stroke basis"
          />
        )
      }
      popover={
        definedColor || pixelNeedsImage ? (
          <DesignRowPopover title={title}>
            {definedColor ? (
              <SidebarSelectField
                id={`sidebar-stroke-basis-pop-${context.row.id}`}
                label="Basis"
                value={p.strokeBasis.value}
                onValueChange={p.strokeBasis.onChange}
                options={basisOptions}
              />
            ) : null}
            {pixelNeedsImage ? (
              <p className="text-xs text-destructive">
                Upload a source image on the Image panel to use pixel stroke.
              </p>
            ) : null}
          </DesignRowPopover>
        ) : undefined
      }
    />
  );
}

function SizeDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'sizeFormat', 'sizeBasis', 'sizeMin', 'sizeMax', 'spread');
  const { isPercent, unit } = visibleSizeFields({ sizeFormat: p.sizeFormat.value });
  const title = designGroupLabel('size', context.rowIndex);
  const suffix = isPercent ? '%' : undefined;
  const inputProps = isPercent ? { min: 0.01, max: 100, step: 'any' } : { min: 1, step: 'any' };

  return (
    <DesignRowChrome
      context={context}
      primary={
        <DesignRowNumberValue
          prefix="Min"
          id={`sidebar-size-min-${context.row.id}`}
          value={p.sizeMin.value}
          onValueChange={p.sizeMin.onChange}
          suffix={suffix}
          inputProps={inputProps}
        />
      }
      secondary={
        <DesignRowNumberValue
          prefix="Max"
          id={`sidebar-size-max-${context.row.id}`}
          value={p.sizeMax.value}
          onValueChange={p.sizeMax.onChange}
          suffix={suffix}
          inputProps={inputProps}
        />
      }
      popover={
        <DesignRowPopover title={title}>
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
        </DesignRowPopover>
      }
    />
  );
}

function LineDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'lineFormat', 'lineBasis', 'lineWidth');
  const title = designGroupLabel('line', context.rowIndex);

  return (
    <DesignRowChrome
      context={context}
      primary={
        <DesignRowNumberValue
          prefix="Width"
          id={`sidebar-line-width-${context.row.id}`}
          value={p.lineWidth.value}
          onValueChange={p.lineWidth.onChange}
          suffix="%"
          inputProps={{ min: 0, step: 0.1 }}
        />
      }
      popover={
        <DesignRowPopover title={title}>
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
        </DesignRowPopover>
      }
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
  const title = designGroupLabel('rotate', context.rowIndex);
  const secondary = definedRotation ? (
    <DesignRowNumberValue
      prefix="Angle"
      id={`sidebar-rotate-value-${context.row.id}`}
      value={p.rotationValue.value}
      onValueChange={p.rotationValue.onChange}
      suffix="°"
      inputProps={{ step: 1 }}
    />
  ) : randomRotationRange ? (
    <DesignRowNumberValue
      prefix="Range"
      id={`sidebar-rotate-range-${context.row.id}`}
      value={p.rotationRange.value}
      onValueChange={p.rotationRange.onChange}
      suffix="°"
      inputProps={{ min: 0, step: 1 }}
    />
  ) : undefined;

  return (
    <>
      <DesignRowChrome
        context={context}
        primary={
          <DesignRowSelect
            id={`sidebar-rotate-basis-${context.row.id}`}
            value={p.rotateBasis.value}
            onValueChange={p.rotateBasis.onChange}
            options={ROTATE_BASIS_GROUPS}
            placeholder="Rotate basis"
          />
        }
        secondary={secondary}
        popover={
          <DesignRowPopover title={title}>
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
          </DesignRowPopover>
        }
      />
      {rotationsList ? (
        <RotationListField
          compact
          rotations={p.rotations.value ?? []}
          onRotationsChange={p.rotations.onChange}
        />
      ) : null}
    </>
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
  const title = designGroupLabel('layout', context.rowIndex);

  return (
    <DesignRowChrome
      context={context}
      primary={
        isGrid ? (
          <DesignRowNumberValue
            prefix="Rows"
            id={`sidebar-layout-rows-${context.row.id}`}
            value={p.layoutRows.value}
            onValueChange={p.layoutRows.onChange}
            inputProps={{ integer: true, max: 3000, min: 1, step: 1 }}
          />
        ) : (
          <DesignRowNumberValue
            prefix="Count"
            id={`sidebar-layout-count-${context.row.id}`}
            value={p.triangleCount.value}
            onValueChange={p.triangleCount.onChange}
            inputProps={{ count: true, min: 1, step: 1 }}
          />
        )
      }
      secondary={
        isGrid ? (
          <DesignRowNumberValue
            prefix="Cols"
            id={`sidebar-layout-cols-${context.row.id}`}
            value={p.layoutColumns.value}
            onValueChange={p.layoutColumns.onChange}
            inputProps={{ integer: true, max: 3000, min: 1, step: 1 }}
          />
        ) : undefined
      }
      popover={
        <DesignRowPopover title={title}>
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
            inputProps={{ integer: true, type: 'number', min: 1 }}
          />
        </DesignRowPopover>
      }
    />
  );
}

function PaletteDesignRow({ context }: DesignRowContentProps) {
  const p = useParamBindings(context.paramsPrefix, 'palette');
  const palette = p.palette.value ?? [];
  const title = designGroupLabel('palette', context.rowIndex);

  return (
    <DesignRowChrome
      context={context}
      primary={
        <div className="flex h-7 min-w-0 flex-1 items-center gap-1 px-1.5">
          {visiblePaletteColors(palette)
            .slice(0, 6)
            .map((entry) => (
              <span
                key={entry.id}
                aria-hidden
                className="size-3.5 shrink-0 rounded-full ring-1 ring-white/15"
                style={{ backgroundColor: sketchColorToCss(entry.color) }}
              />
            ))}
          <span className="truncate text-[11px] text-muted-foreground tabular-nums">
            {visiblePaletteColors(palette).length}/{palette.length}
          </span>
        </div>
      }
      popover={
        <DesignRowPopover
          title={title}
          className={PALETTE_EDITOR_POPOVER_CLASS}
          bodyClassName="space-y-2"
          headerActions={
            <PaletteHeaderAddButton onClick={paletteAddColorAction(p.palette.onChange, palette)} />
          }
        >
          <PaletteColorList palette={palette} onPaletteChange={p.palette.onChange} />
        </DesignRowPopover>
      }
    />
  );
}

export function FillDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="fill"
      title="Fill"
      inheritToggle={inheritToggle}
      RowComponent={FillDesignRow}
    />
  );
}

export function StrokeDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="stroke"
      title="Stroke"
      inheritToggle={inheritToggle}
      RowComponent={StrokeDesignRow}
    />
  );
}

export function SizeDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="size"
      title="Size"
      inheritToggle={inheritToggle}
      RowComponent={SizeDesignRow}
    />
  );
}

export function LineDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="line"
      title="Line"
      inheritToggle={inheritToggle}
      RowComponent={LineDesignRow}
    />
  );
}

export function RotateDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="rotate"
      title="Rotate"
      inheritToggle={inheritToggle}
      RowComponent={RotateDesignRow}
    />
  );
}

export function LayoutDesignPanelForm({ inheritToggle }: LayerDesignPanelFormProps) {
  return (
    <DesignRowsListPanel
      group="layout"
      title="Layout"
      inheritToggle={inheritToggle}
      RowComponent={LayoutDesignRow}
    />
  );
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
  return (
    <DesignRowsListPanel
      group="palette"
      title="Palette"
      inheritToggle={inheritToggle}
      RowComponent={PaletteDesignRow}
    />
  );
}
