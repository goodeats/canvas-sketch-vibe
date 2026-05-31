import { Controller, useFormContext } from 'react-hook-form';
import { isArrayRotateBasis, placementModes, resolveActiveLayerIndex, sketchTypes } from '@shared/sketch';
import type { PlacementMode, SketchDraft } from '@shared/sketch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { DesignPanelStack, InspectorPanel, InspectorPanelPopover } from './InspectorPanel';
import { LayersPanel } from './LayersPanel';
import { PalettePanel } from './PalettePanel';
import { RotateEntriesEditor } from './RotationsPanel';
import { useLayerParamsPath } from './useLayerParamsPath';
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

export function DesignPanels() {
  const { control, watch } = useFormContext<SketchDraft>();
  const layerParamsPath = useLayerParamsPath();
  const sketchType = watch('type');
  const layers = watch('layers') ?? [];
  const activeLayerId = watch('activeLayerId');
  const activeIndex = resolveActiveLayerIndex({ layers, activeLayerId });
  const layerParams = watch(`layers.${activeIndex}.params`) ?? watch('params');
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

      <InspectorPanel title="Frame">
        <NumberParamField
          name="canvasWidth"
          label="W"
          compact
          inputProps={{ type: 'number', min: 100, step: 1 }}
        />
        <NumberParamField
          name="canvasHeight"
          label="H"
          compact
          inputProps={{ type: 'number', min: 100, step: 1 }}
        />
      </InspectorPanel>

      <InspectorPanel
        title="Layout"
        popover={(
          <InspectorPanelPopover title="Layout">
            <LayoutStyleParamField paramsPrefix={layerParamsPath} />
            {isGridLayout ? (
              <>
                <NumberParamField
                  name="layoutRows"
                  label="Rows"
                  paramsPrefix={layerParamsPath}
                  inputProps={{ type: 'number', min: 1 }}
                />
                <NumberParamField
                  name="layoutColumns"
                  label="Columns"
                  paramsPrefix={layerParamsPath}
                  inputProps={{ type: 'number', min: 1 }}
                />
              </>
            ) : (
              <NumberParamField
                name="triangleCount"
                label="Count"
                paramsPrefix={layerParamsPath}
                inputProps={{ type: 'number', min: 1 }}
              />
            )}
            <Controller
              name={`${layerParamsPath}.placementMode`}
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
              paramsPrefix={layerParamsPath}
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
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', min: 1 }}
            />
            <NumberParamField
              name="layoutColumns"
              label="Cols"
              compact
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', min: 1 }}
            />
          </>
        ) : (
          <NumberParamField
            name="triangleCount"
            label="Count"
            compact
            paramsPrefix={layerParamsPath}
            inputProps={{ type: 'number', min: 1 }}
          />
        )}
      </InspectorPanel>

      <InspectorPanel
        title="Size"
        popover={(
          <InspectorPanelPopover title="Size">
            <SizeFormatParamField paramsPrefix={layerParamsPath} />
            <SizeBasisParamField paramsPrefix={layerParamsPath} />
            <NumberParamField
              name="spread"
              label="Spread"
              paramsPrefix={layerParamsPath}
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
              paramsPrefix={layerParamsPath}
              min={0.01}
              max={100}
              step={0.1}
            />
            <PercentParamField
              name="sizeMax"
              label={`Max (${sizeUnit})`}
              compact
              paramsPrefix={layerParamsPath}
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
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
            <NumberParamField
              name="sizeMax"
              label={`Max (${sizeUnit})`}
              compact
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', min: 1, step: 1 }}
            />
          </>
        )}
      </InspectorPanel>

      <PalettePanel paramsPrefix={layerParamsPath} />

      <InspectorPanel
        title="Fill"
        popover={(
          <InspectorPanelPopover title="Fill">
            {showDefinedFillColor ? (
              <ColorParamField name="fillColor" label="Defined color" paramsPrefix={layerParamsPath} />
            ) : null}
            <NumberParamField
              name="opacityMin"
              label="Opacity min"
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
            <NumberParamField
              name="opacityMax"
              label="Opacity max"
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        <FillBasisParamField compact paramsPrefix={layerParamsPath} />
      </InspectorPanel>

      <InspectorPanel
        title="Stroke"
        popover={(
          <InspectorPanelPopover title="Stroke">
            {showDefinedStrokeColor ? (
              <ColorParamField name="strokeColor" label="Defined color" paramsPrefix={layerParamsPath} />
            ) : null}
          </InspectorPanelPopover>
        )}
      >
        <StrokeBasisParamField compact paramsPrefix={layerParamsPath} />
      </InspectorPanel>

      <InspectorPanel
        title="Line"
        popover={(
          <InspectorPanelPopover title="Line">
            <LineFormatParamField paramsPrefix={layerParamsPath} />
            <LineBasisParamField paramsPrefix={layerParamsPath} />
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
              paramsPrefix={layerParamsPath}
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
            paramsPrefix={layerParamsPath}
            inputProps={{ type: 'number', min: 0, step: 1 }}
          />
        )}
      </InspectorPanel>

      <InspectorPanel
        title="Rotate"
        popover={(
          <InspectorPanelPopover title="Rotate">
            <RotateBasisParamField paramsPrefix={layerParamsPath} />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="Degrees"
                paramsPrefix={layerParamsPath}
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Random range"
                paramsPrefix={layerParamsPath}
                inputProps={{ type: 'number', min: 0 }}
              />
            ) : null}
            {showRotationsList ? <RotateEntriesEditor paramsPrefix={layerParamsPath} /> : null}
            <NumberParamField
              name="tiltRange"
              label="3D tilt max (°)"
              paramsPrefix={layerParamsPath}
              inputProps={{ type: 'number', min: 0, step: 1 }}
            />
            <p className="text-xs text-muted-foreground">
              Random X/Y tilt in 3D space. Use 0 for flat, equilateral triangles.
            </p>
            <NumberParamField name="depthMin" label="Depth min" paramsPrefix={layerParamsPath} inputProps={{ type: 'number' }} />
            <NumberParamField name="depthMax" label="Depth max" paramsPrefix={layerParamsPath} inputProps={{ type: 'number' }} />
          </InspectorPanelPopover>
        )}
      >
        <div className="flex w-full min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <RotateBasisParamField compact paramsPrefix={layerParamsPath} />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="°"
                compact
                paramsPrefix={layerParamsPath}
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Max°"
                compact
                paramsPrefix={layerParamsPath}
                inputProps={{ type: 'number', min: 0, step: 1 }}
              />
            ) : null}
          </div>
          {showRotationsList ? <RotateEntriesEditor compact paramsPrefix={layerParamsPath} /> : null}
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
