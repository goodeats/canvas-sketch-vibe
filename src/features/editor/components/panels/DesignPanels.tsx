import { Controller, useFormContext } from 'react-hook-form';
import { isArrayRotateBasis, placementModes, sketchTypes } from '@shared/sketch';
import type { PlacementMode, SketchDraft, SketchListItem } from '@shared/sketch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { DesignPanelStack, InspectorPanel, InspectorPanelPopover } from './InspectorPanel';
import { FrameExportPopover } from './FrameExportPopover';
import { LayerOverrideToggle } from './LayerOverrideToggle';
import { LayersPanel } from './LayersPanel';
import { PalettePanel } from './PalettePanel';
import { RotateEntriesEditor } from './RotationsPanel';
import {
  useLayerGroupParamsPrefix,
  useResolvedActiveLayerParams
} from './useLayerGroupParamsPrefix';
import {
  ColorParamField,
  FillBasisParamField,
  LayoutStyleParamField,
  LineBasisParamField,
  LineFormatParamField,
  NumberParamField,
  PercentParamField,
  RotateBasisParamField,
  SizeBasisParamField,
  SizeFormatParamField,
  StrokeBasisParamField
} from './paramFields';

interface DesignPanelsProps {
  selectedSketch: SketchListItem | null;
}

export function DesignPanels({ selectedSketch }: DesignPanelsProps) {
  const { control, watch } = useFormContext<SketchDraft>();
  const layoutParamsPath = useLayerGroupParamsPrefix('layout');
  const sizeParamsPath = useLayerGroupParamsPrefix('size');
  const paletteParamsPath = useLayerGroupParamsPrefix('palette');
  const fillParamsPath = useLayerGroupParamsPrefix('fill');
  const strokeParamsPath = useLayerGroupParamsPrefix('stroke');
  const lineParamsPath = useLayerGroupParamsPrefix('line');
  const rotateParamsPath = useLayerGroupParamsPrefix('rotate');
  const layerParams = useResolvedActiveLayerParams();
  const sketchType = watch('type');
  const fillBasis = layerParams.fillBasis;
  const strokeBasis = layerParams.strokeBasis;
  const sizeFormat = layerParams.sizeFormat;
  const lineFormat = layerParams.lineFormat;
  const rotateBasis = layerParams.rotateBasis;
  const layoutStyle = layerParams.layoutStyle;
  const isGridLayout = layoutStyle === 'grid';
  const isPercentSize = sizeFormat === 'percent';
  const isPercentLine = lineFormat === 'percent';
  const sizeUnit = isPercentSize ? '%' : 'px';
  const lineUnit = isPercentLine ? '%' : 'px';
  const isLayered = sketchTypes[sketchType]?.layered ?? false;
  const showDefinedFillColor = fillBasis === 'defined';
  const showDefinedStrokeColor = strokeBasis === 'defined';
  const showDefinedRotation = rotateBasis === 'defined';
  const showRandomRotationRange = rotateBasis === 'random';
  const showRotationsList = isArrayRotateBasis(rotateBasis);

  return (
    <DesignPanelStack>
      <LayersPanel />

      <InspectorPanel
        title="Frame"
        popover={<FrameExportPopover selectedSketch={selectedSketch} />}
      >
        <NumberParamField
          name="canvasWidth"
          label="W"
          compact
          inputProps={{ type: 'number', min: 100, step: 1, 'aria-label': 'Width' }}
        />
        <NumberParamField
          name="canvasHeight"
          label="H"
          compact
          inputProps={{ type: 'number', min: 100, step: 1, 'aria-label': 'Height' }}
        />
      </InspectorPanel>

      <InspectorPanel
        title="Layout"
        inheritToggle={<LayerOverrideToggle group="layout" />}
        popover={(
          <InspectorPanelPopover title="Layout">
            <LayoutStyleParamField paramsPrefix={layoutParamsPath} />
            {isGridLayout ? (
              <>
                <NumberParamField
                  name="layoutRows"
                  label="Rows"
                  paramsPrefix={layoutParamsPath}
                  inputProps={{ type: 'number', min: 1 }}
                />
                <NumberParamField
                  name="layoutColumns"
                  label="Columns"
                  paramsPrefix={layoutParamsPath}
                  inputProps={{ type: 'number', min: 1 }}
                />
              </>
            ) : (
              <NumberParamField
                name="triangleCount"
                label="Count"
                paramsPrefix={layoutParamsPath}
                inputProps={{ type: 'number', min: 1 }}
              />
            )}
            <Controller
              name={`${layoutParamsPath}.placementMode`}
              control={control}
              render={({ field }) => (
                <div className="grid gap-2">
                  <Label htmlFor="placement-mode">Placement</Label>
                  <Select
                    value={field.value}
                    onValueChange={(value) => field.onChange(value as PlacementMode)}
                  >
                    <SelectTrigger id="placement-mode" className="w-full">
                      <SelectValue placeholder="Select placement mode" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(placementModes).map(([mode, label]) => (
                        <SelectItem key={mode} value={mode}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            <NumberParamField
              name="bandCount"
              label="Band count"
              paramsPrefix={layoutParamsPath}
              inputProps={{ type: 'number', min: 1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        {isGridLayout ? (
          <>
            <NumberParamField
              name="layoutRows"
              label="Rows"
              compact
              paramsPrefix={layoutParamsPath}
              inputProps={{ type: 'number', min: 1 }}
            />
            <NumberParamField
              name="layoutColumns"
              label="Cols"
              compact
              paramsPrefix={layoutParamsPath}
              inputProps={{ type: 'number', min: 1 }}
            />
          </>
        ) : (
          <NumberParamField
            name="triangleCount"
            label="Count"
            compact
            paramsPrefix={layoutParamsPath}
            inputProps={{ type: 'number', min: 1 }}
          />
        )}
      </InspectorPanel>

      <InspectorPanel
        title="Size"
        inheritToggle={<LayerOverrideToggle group="size" />}
        popover={(
          <InspectorPanelPopover title="Size">
            <SizeFormatParamField paramsPrefix={sizeParamsPath} />
            <SizeBasisParamField paramsPrefix={sizeParamsPath} />
            <NumberParamField
              name="spread"
              label="Spread"
              paramsPrefix={sizeParamsPath}
              inputProps={{ type: 'number', step: '0.01', min: 0.1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        {isPercentSize ? (
          <div className="flex w-full min-w-0 flex-col gap-2">
            <PercentParamField
              name="sizeMin"
              label={`Min (${sizeUnit})`}
              compact
              paramsPrefix={sizeParamsPath}
              min={0.01}
              max={100}
              step={0.1}
            />
            <PercentParamField
              name="sizeMax"
              label={`Max (${sizeUnit})`}
              compact
              paramsPrefix={sizeParamsPath}
              min={0.01}
              max={100}
              step={0.1}
            />
          </div>
        ) : (
          <>
            <NumberParamField
              name="sizeMin"
              label={`Min (${sizeUnit})`}
              compact
              paramsPrefix={sizeParamsPath}
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
            <NumberParamField
              name="sizeMax"
              label={`Max (${sizeUnit})`}
              compact
              paramsPrefix={sizeParamsPath}
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
          </>
        )}
      </InspectorPanel>

      <PalettePanel paramsPrefix={paletteParamsPath} inheritToggle={<LayerOverrideToggle group="palette" />} />

      <InspectorPanel
        title="Fill"
        inheritToggle={<LayerOverrideToggle group="fill" />}
        popover={(
          <InspectorPanelPopover title="Fill">
            {showDefinedFillColor ? (
              <ColorParamField name="fillColor" label="Defined color" paramsPrefix={fillParamsPath} />
            ) : null}
            <NumberParamField
              name="opacityMin"
              label="Opacity min"
              paramsPrefix={fillParamsPath}
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
            <NumberParamField
              name="opacityMax"
              label="Opacity max"
              paramsPrefix={fillParamsPath}
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        <FillBasisParamField compact paramsPrefix={fillParamsPath} />
      </InspectorPanel>

      <InspectorPanel
        title="Stroke"
        inheritToggle={<LayerOverrideToggle group="stroke" />}
        popover={(
          <InspectorPanelPopover title="Stroke">
            {showDefinedStrokeColor ? (
              <ColorParamField name="strokeColor" label="Defined color" paramsPrefix={strokeParamsPath} />
            ) : null}
          </InspectorPanelPopover>
        )}
      >
        <StrokeBasisParamField compact paramsPrefix={strokeParamsPath} />
      </InspectorPanel>

      <InspectorPanel
        title="Line"
        inheritToggle={<LayerOverrideToggle group="line" />}
        popover={(
          <InspectorPanelPopover title="Line">
            <LineFormatParamField paramsPrefix={lineParamsPath} />
            <LineBasisParamField paramsPrefix={lineParamsPath} />
            <p className="text-xs text-muted-foreground">
              Set width to 0 to hide outlines. Width is a percent of the chosen basis length.
            </p>
          </InspectorPanelPopover>
        )}
      >
        {isPercentLine ? (
          <div className="flex w-full min-w-0 flex-col gap-2">
            <PercentParamField
              name="lineWidth"
              label={`Width (${lineUnit})`}
              compact
              paramsPrefix={lineParamsPath}
              min={0}
              max={100}
              step={0.1}
            />
          </div>
        ) : (
          <NumberParamField
            name="lineWidth"
            label={`Width (${lineUnit})`}
            compact
            paramsPrefix={lineParamsPath}
            inputProps={{ type: 'number', min: 0, step: 1 }}
          />
        )}
      </InspectorPanel>

      <InspectorPanel
        title="Rotate"
        inheritToggle={<LayerOverrideToggle group="rotate" />}
        popover={(
          <InspectorPanelPopover title="Rotate">
            <RotateBasisParamField paramsPrefix={rotateParamsPath} />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="Degrees"
                paramsPrefix={rotateParamsPath}
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Random range"
                paramsPrefix={rotateParamsPath}
                inputProps={{ type: 'number', min: 0 }}
              />
            ) : null}
            {showRotationsList ? <RotateEntriesEditor paramsPrefix={rotateParamsPath} /> : null}
            <NumberParamField
              name="tiltRange"
              label="3D tilt max (°)"
              paramsPrefix={rotateParamsPath}
              inputProps={{ type: 'number', min: 0, step: 1 }}
            />
            <p className="text-xs text-muted-foreground">
              Random X/Y tilt in 3D space. Use 0 for flat, equilateral triangles.
            </p>
            <NumberParamField name="depthMin" label="Depth min" paramsPrefix={rotateParamsPath} inputProps={{ type: 'number' }} />
            <NumberParamField name="depthMax" label="Depth max" paramsPrefix={rotateParamsPath} inputProps={{ type: 'number' }} />
          </InspectorPanelPopover>
        )}
      >
        <div className="flex w-full min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <RotateBasisParamField compact paramsPrefix={rotateParamsPath} />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="°"
                compact
                paramsPrefix={rotateParamsPath}
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Max°"
                compact
                paramsPrefix={rotateParamsPath}
                inputProps={{ type: 'number', min: 0, step: 1 }}
              />
            ) : null}
          </div>
          {showRotationsList ? <RotateEntriesEditor compact paramsPrefix={rotateParamsPath} /> : null}
        </div>
      </InspectorPanel>

      <InspectorPanel
        title="Background"
        popover={(
          <InspectorPanelPopover title="Background">
            <ColorParamField name="accentColor" label="Accent" />
            {isLayered ? (
              <>
                <NumberParamField
                  name="driftSpeed"
                  label="Drift speed"
                  inputProps={{ type: 'number', step: '0.0001' }}
                />
                <NumberParamField
                  name="ambientLight"
                  label="Ambient light"
                  inputProps={{ type: 'number', step: '0.1', min: 0 }}
                />
                <NumberParamField
                  name="keyLightIntensity"
                  label="Key light"
                  inputProps={{ type: 'number', step: '0.1', min: 0 }}
                />
                <NumberParamField
                  name="fillLightIntensity"
                  label="Fill light"
                  inputProps={{ type: 'number', step: '0.1', min: 0 }}
                />
                <NumberParamField
                  name="fogNear"
                  label="Fog near"
                  inputProps={{ type: 'number', min: 0 }}
                />
                <NumberParamField
                  name="fogFar"
                  label="Fog far"
                  inputProps={{ type: 'number', min: 0 }}
                />
              </>
            ) : null}
          </InspectorPanelPopover>
        )}
      >
        <ColorParamField name="backgroundTop" label="Top" compact />
        <ColorParamField name="backgroundBottom" label="Bottom" compact />
      </InspectorPanel>
    </DesignPanelStack>
  );
}
