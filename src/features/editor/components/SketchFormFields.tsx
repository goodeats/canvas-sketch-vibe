import type { ComponentProps, ReactNode } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { placementModes } from '@shared/sketch';
import type { PlacementMode, SketchDraft, SketchParams } from '@shared/sketch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type NumericFieldConfig = {
  key: keyof Pick<SketchParams,
    | 'canvasWidth'
    | 'canvasHeight'
    | 'bandCount'
    | 'triangleCount'
    | 'spread'
    | 'sizeMin'
    | 'sizeMax'
    | 'depthMin'
    | 'depthMax'
    | 'rotationRange'
    | 'tiltRange'
    | 'opacityMin'
    | 'opacityMax'
    | 'driftSpeed'
    | 'ambientLight'
    | 'keyLightIntensity'
    | 'fillLightIntensity'
    | 'fogNear'
    | 'fogFar'
  >;
  label: string;
  inputProps?: ComponentProps<typeof Input>;
};

type ColorFieldConfig = {
  key: keyof Pick<SketchParams, 'backgroundTop' | 'backgroundBottom' | 'accentColor' | 'fillColor'>;
  label: string;
};

type SketchFieldPath =
  | `params.${NumericFieldConfig['key']}`
  | `params.${ColorFieldConfig['key']}`
  | 'params.palette'
  | 'params.placementMode';

const frameFields: NumericFieldConfig[] = [
  { key: 'canvasWidth', label: 'Width', inputProps: { type: 'number', min: 100, step: 1 } },
  { key: 'canvasHeight', label: 'Height', inputProps: { type: 'number', min: 100, step: 1 } }
];

const layoutFields: NumericFieldConfig[] = [
  { key: 'bandCount', label: 'Band Count', inputProps: { type: 'number', min: 1 } },
  { key: 'triangleCount', label: 'Triangle Count', inputProps: { type: 'number', min: 1 } },
  { key: 'spread', label: 'Spread', inputProps: { type: 'number', step: '0.01', min: '0.1' } }
];

const geometryFields: NumericFieldConfig[] = [
  { key: 'sizeMin', label: 'Size Min', inputProps: { type: 'number', min: 1 } },
  { key: 'sizeMax', label: 'Size Max', inputProps: { type: 'number', min: 1 } },
  { key: 'depthMin', label: 'Depth Min', inputProps: { type: 'number' } },
  { key: 'depthMax', label: 'Depth Max', inputProps: { type: 'number' } },
  { key: 'rotationRange', label: 'Rotation Range', inputProps: { type: 'number', min: 0 } },
  { key: 'tiltRange', label: 'Tilt Range', inputProps: { type: 'number', min: 0 } }
];

const motionAndLightingFields: NumericFieldConfig[] = [
  { key: 'opacityMin', label: 'Opacity Min', inputProps: { type: 'number', step: '0.01', min: '0', max: '1' } },
  { key: 'opacityMax', label: 'Opacity Max', inputProps: { type: 'number', step: '0.01', min: '0', max: '1' } },
  { key: 'driftSpeed', label: 'Drift Speed', inputProps: { type: 'number', step: '0.0001' } },
  { key: 'ambientLight', label: 'Ambient Light', inputProps: { type: 'number', step: '0.1', min: '0' } },
  { key: 'keyLightIntensity', label: 'Key Light', inputProps: { type: 'number', step: '0.1', min: '0' } },
  { key: 'fillLightIntensity', label: 'Fill Light', inputProps: { type: 'number', step: '0.1', min: '0' } },
  { key: 'fogNear', label: 'Fog Near', inputProps: { type: 'number', min: 0 } },
  { key: 'fogFar', label: 'Fog Far', inputProps: { type: 'number', min: 0 } }
];

const colorFields: ColorFieldConfig[] = [
  { key: 'backgroundTop', label: 'Background Top' },
  { key: 'backgroundBottom', label: 'Background Bottom' },
  { key: 'accentColor', label: 'Accent Color' },
  { key: 'fillColor', label: 'Fill Color' }
];

function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function NumberField({
  field,
}: {
  field: NumericFieldConfig;
}) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${field.key}`;

  return (
    <Controller
      name={`params.${field.key}` satisfies SketchFieldPath}
      control={control}
      render={({ field: controllerField }) => (
        <div className="grid gap-2">
          <Label htmlFor={id}>{field.label}</Label>
          <Input
            id={id}
            value={controllerField.value}
            onChange={(event) => controllerField.onChange(Number(event.target.value))}
            {...field.inputProps}
          />
        </div>
      )}
    />
  );
}

function ColorField({
  field,
}: {
  field: ColorFieldConfig;
}) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${field.key}`;

  return (
    <Controller
      name={`params.${field.key}` satisfies SketchFieldPath}
      control={control}
      render={({ field: controllerField }) => (
        <div className="grid gap-2">
          <Label htmlFor={id}>{field.label}</Label>
          <Input
            id={id}
            type="color"
            className="h-10"
            value={controllerField.value}
            onChange={controllerField.onChange}
          />
        </div>
      )}
    />
  );
}

export function SketchFormFields() {
  const { control } = useFormContext<SketchDraft>();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Frame</CardTitle>
          <CardDescription>Sketch output dimensions in pixels. Preview letterboxes to this aspect ratio.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGrid>
            {frameFields.map((field) => (
              <NumberField key={field.key} field={field} />
            ))}
          </FieldGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Layout</CardTitle>
          <CardDescription>Control overall placement and density before tuning finer detail.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Controller
            name={'params.placementMode' satisfies SketchFieldPath}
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
          <FieldGrid>
            {layoutFields.map((field) => (
              <NumberField key={field.key} field={field} />
            ))}
          </FieldGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Geometry</CardTitle>
          <CardDescription>Shape the triangle field with size, depth, and rotation controls.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGrid>
            {geometryFields.map((field) => (
              <NumberField key={field.key} field={field} />
            ))}
          </FieldGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Motion and Lighting</CardTitle>
          <CardDescription>Dial in atmosphere, opacity, drift, and the scene lighting balance.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGrid>
            {motionAndLightingFields.map((field) => (
              <NumberField key={field.key} field={field} />
            ))}
          </FieldGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Color</CardTitle>
          <CardDescription>Palette and background colors update the live preview immediately.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Controller
            name={'params.palette' satisfies SketchFieldPath}
            control={control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="palette">Palette</Label>
                <Textarea
                  id="palette"
                  rows={3}
                  value={Array.isArray(field.value) ? field.value.join(', ') : ''}
                  onChange={(event) => field.onChange(
                    event.target.value
                      .split(',')
                      .map((entry) => entry.trim())
                      .filter(Boolean)
                  )}
                />
                <p className="text-sm text-muted-foreground">Separate colors with commas, for example `#f25f5c, #ffe066`.</p>
              </div>
            )}
          />
          <FieldGrid>
            {colorFields.map((field) => (
              <ColorField key={field.key} field={field} />
            ))}
          </FieldGrid>
        </CardContent>
      </Card>
    </div>
  );
}
