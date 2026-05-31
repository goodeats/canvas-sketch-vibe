import { Controller, useFormContext } from 'react-hook-form';
import { isArrayRotateBasis, placementModes, sketchTypes } from '@shared/sketch';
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
import { PalettePanel } from './PalettePanel';
import { RotateEntriesEditor } from './RotationsPanel';
import {
  ColorParamField,
  FillBasisParamField,
  LayoutStyleParamField,
  NumberParamField,
  RotateBasisParamField,
  SizeBasisParamField,
  SizeFormatParamField
} from './paramFields';

export function DesignPanels() {
  const { control, watch } = useFormContext<SketchDraft>();
  const sketchType = watch('type');
  const fillBasis = watch('params.fillBasis');
  const sizeFormat = watch('params.sizeFormat');
  const rotateBasis = watch('params.rotateBasis');
  const layoutStyle = watch('params.layoutStyle');
  const isGridLayout = layoutStyle === 'grid';
  const isPercentSize = sizeFormat === 'percent';
  const sizeUnit = isPercentSize ? '%' : 'px';
  const isLayered = sketchTypes[sketchType]?.layered ?? false;
  const showDefinedFillColor = fillBasis === 'defined';
  const showDefinedRotation = rotateBasis === 'defined';
  const showRandomRotationRange = rotateBasis === 'random';
  const showRotationsList = isArrayRotateBasis(rotateBasis);

  return (
    <DesignPanelStack>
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
            <LayoutStyleParamField />
            {isGridLayout ? (
              <>
                <NumberParamField
                  name="layoutRows"
                  label="Rows"
                  inputProps={{ type: 'number', min: 1 }}
                />
                <NumberParamField
                  name="layoutColumns"
                  label="Columns"
                  inputProps={{ type: 'number', min: 1 }}
                />
              </>
            ) : (
              <NumberParamField
                name="triangleCount"
                label="Count"
                inputProps={{ type: 'number', min: 1 }}
              />
            )}
            <Controller
              name="params.placementMode"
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
              inputProps={{ type: 'number', min: 1 }}
            />
            <NumberParamField
              name="layoutColumns"
              label="Cols"
              compact
              inputProps={{ type: 'number', min: 1 }}
            />
          </>
        ) : (
          <NumberParamField
            name="triangleCount"
            label="Count"
            compact
            inputProps={{ type: 'number', min: 1 }}
          />
        )}
      </InspectorPanel>

      <InspectorPanel
        title="Size"
        popover={(
          <InspectorPanelPopover title="Size">
            <SizeFormatParamField />
            <SizeBasisParamField />
            <NumberParamField
              name="spread"
              label="Spread"
              inputProps={{ type: 'number', step: '0.01', min: 0.1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        <NumberParamField
          name="sizeMin"
          label={`Min (${sizeUnit})`}
          compact
          inputProps={{
            type: 'number',
            min: isPercentSize ? 0.01 : 1,
            step: isPercentSize ? 0.01 : 1
          }}
        />
        <NumberParamField
          name="sizeMax"
          label={`Max (${sizeUnit})`}
          compact
          inputProps={{
            type: 'number',
            min: isPercentSize ? 0.01 : 1,
            step: isPercentSize ? 0.01 : 1
          }}
        />
      </InspectorPanel>

      <PalettePanel />

      <InspectorPanel
        title="Fill"
        popover={(
          <InspectorPanelPopover title="Fill">
            {showDefinedFillColor ? (
              <ColorParamField name="fillColor" label="Defined color" />
            ) : null}
            <NumberParamField
              name="opacityMin"
              label="Opacity min"
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
            <NumberParamField
              name="opacityMax"
              label="Opacity max"
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
          </InspectorPanelPopover>
        )}
      >
        <FillBasisParamField compact />
      </InspectorPanel>

      <InspectorPanel
        title="Rotate"
        popover={(
          <InspectorPanelPopover title="Rotate">
            <RotateBasisParamField />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="Degrees"
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Random range"
                inputProps={{ type: 'number', min: 0 }}
              />
            ) : null}
            {showRotationsList ? <RotateEntriesEditor /> : null}
            <NumberParamField
              name="tiltRange"
              label="3D tilt max (°)"
              inputProps={{ type: 'number', min: 0, step: 1 }}
            />
            <p className="text-xs text-muted-foreground">
              Random X/Y tilt in 3D space. Use 0 for flat, equilateral triangles.
            </p>
            <NumberParamField name="depthMin" label="Depth min" inputProps={{ type: 'number' }} />
            <NumberParamField name="depthMax" label="Depth max" inputProps={{ type: 'number' }} />
          </InspectorPanelPopover>
        )}
      >
        <div className="flex w-full min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <RotateBasisParamField compact />
            {showDefinedRotation ? (
              <NumberParamField
                name="rotationValue"
                label="°"
                compact
                inputProps={{ type: 'number', step: 1 }}
              />
            ) : null}
            {showRandomRotationRange ? (
              <NumberParamField
                name="rotationRange"
                label="Max°"
                compact
                inputProps={{ type: 'number', min: 0, step: 1 }}
              />
            ) : null}
          </div>
          {showRotationsList ? <RotateEntriesEditor compact /> : null}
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
