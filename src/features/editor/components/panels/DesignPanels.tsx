import { Controller, useFormContext } from 'react-hook-form';
import { placementModes, sketchTypes } from '@shared/sketch';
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
import {
  FillDesignPanelForm,
  LineDesignPanelForm,
  RotateDesignPanelForm,
  SizeDesignPanelForm,
  StrokeDesignPanelForm
} from './designPanelForms';
import { FrameExportPopover } from './FrameExportPopover';
import { LayerOverrideToggle } from './LayerOverrideToggle';
import { LayersPanel } from './LayersPanel';
import { PalettePanel } from './PalettePanel';
import {
  useLayerGroupParamsPrefix,
  useResolvedActiveLayerParams
} from './useLayerGroupParamsPrefix';
import {
  ColorParamField,
  LayoutStyleParamField,
  NumberParamField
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
  const layoutStyle = layerParams.layoutStyle;
  const isGridLayout = layoutStyle === 'grid';
  const isLayered = sketchTypes[sketchType]?.layered ?? false;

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

      <SizeDesignPanelForm
        paramsPrefix={sizeParamsPath}
        inheritToggle={<LayerOverrideToggle group="size" />}
      />

      <PalettePanel paramsPrefix={paletteParamsPath} inheritToggle={<LayerOverrideToggle group="palette" />} />

      <FillDesignPanelForm
        paramsPrefix={fillParamsPath}
        inheritToggle={<LayerOverrideToggle group="fill" />}
      />

      <StrokeDesignPanelForm
        paramsPrefix={strokeParamsPath}
        inheritToggle={<LayerOverrideToggle group="stroke" />}
      />

      <LineDesignPanelForm
        paramsPrefix={lineParamsPath}
        inheritToggle={<LayerOverrideToggle group="line" />}
      />

      <RotateDesignPanelForm
        paramsPrefix={rotateParamsPath}
        inheritToggle={<LayerOverrideToggle group="rotate" />}
      />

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
