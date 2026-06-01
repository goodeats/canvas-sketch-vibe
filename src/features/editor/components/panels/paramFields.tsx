import type { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import type {
  FillBasis,
  LayoutStyle,
  LineBasis,
  LineFormat,
  RotateBasis,
  SizeBasis,
  SizeFormat,
  SketchDraft,
  SketchParams,
  StrokeBasis
} from '@shared/sketch';
import type { Input } from '@/components/ui/input';
import {
  FILL_BASIS_OPTIONS,
  LAYOUT_STYLE_OPTIONS,
  LINE_BASIS_OPTIONS,
  LINE_FORMAT_OPTIONS,
  ROTATE_BASIS_GROUPS,
  SIZE_BASIS_OPTIONS,
  SIZE_FORMAT_OPTIONS,
  STROKE_BASIS_OPTIONS
} from '@/components/sidebar/design-types/basisOptions';
import {
  SidebarColorField,
  SidebarNumberField,
  SidebarPercentField,
  SidebarSelectField
} from '@/components/sidebar';
import type { ParamsPath } from './useParamBinding';

type NumericParamKey = {
  [K in keyof SketchParams]: SketchParams[K] extends number ? K : never;
}[keyof SketchParams];

type ColorParamKey = 'backgroundTop' | 'backgroundBottom' | 'accentColor' | 'fillColor' | 'strokeColor';

export type { ParamsPath };

interface NumberParamFieldProps {
  name: NumericParamKey;
  label: string;
  compact?: boolean;
  paramsPrefix?: ParamsPath;
  inputProps?: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'id' | 'className'>;
}

export function NumberParamField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params',
  inputProps
}: NumberParamFieldProps) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${paramsPrefix}-${name}`;

  return (
    <Controller
      name={`${paramsPrefix}.${name}`}
      control={control}
      render={({ field }) => (
        <SidebarNumberField
          id={id}
          label={label}
          value={field.value ?? 0}
          onValueChange={field.onChange}
          compact={compact}
          inputProps={inputProps}
        />
      )}
    />
  );
}

interface PercentParamFieldProps {
  name: NumericParamKey;
  label: string;
  compact?: boolean;
  paramsPrefix?: ParamsPath;
  min?: number;
  max?: number;
  step?: number;
}

export function PercentParamField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params',
  min = 0,
  max = 100,
  step = 0.1
}: PercentParamFieldProps) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${paramsPrefix}-${name}`;

  return (
    <Controller
      name={`${paramsPrefix}.${name}`}
      control={control}
      render={({ field }) => (
        <SidebarPercentField
          id={id}
          label={label}
          value={field.value ?? 0}
          onValueChange={field.onChange}
          compact={compact}
          min={min}
          max={max}
          step={step}
        />
      )}
    />
  );
}

interface ColorParamFieldProps {
  name: ColorParamKey;
  label: string;
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}

export function ColorParamField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params'
}: ColorParamFieldProps) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${paramsPrefix}-${name}`;

  return (
    <Controller
      name={`${paramsPrefix}.${name}`}
      control={control}
      render={({ field }) => (
        <SidebarColorField
          id={id}
          label={label}
          value={field.value ?? '#000000'}
          onValueChange={field.onChange}
          compact={compact}
        />
      )}
    />
  );
}

export function FillBasisParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.fillBasis`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-fill-basis"
          label="Basis"
          value={field.value ?? 'defined'}
          onValueChange={(value) => field.onChange(value as FillBasis)}
          options={FILL_BASIS_OPTIONS}
          placeholder="Fill basis"
          compact={compact}
        />
      )}
    />
  );
}

export function SizeFormatParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.sizeFormat`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-size-format"
          label="Format"
          value={field.value ?? 'percent'}
          onValueChange={(value) => field.onChange(value as SizeFormat)}
          options={SIZE_FORMAT_OPTIONS}
          placeholder="Size format"
          compact={compact}
        />
      )}
    />
  );
}

export function SizeBasisParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.sizeBasis`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-size-basis"
          label="Basis"
          value={field.value ?? 'canvasWidth'}
          onValueChange={(value) => field.onChange(value as SizeBasis)}
          options={SIZE_BASIS_OPTIONS}
          placeholder="Size basis"
          compact={compact}
        />
      )}
    />
  );
}

export function RotateBasisParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.rotateBasis`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-rotate-basis"
          label="Basis"
          value={field.value ?? 'defined'}
          onValueChange={(value) => field.onChange(value as RotateBasis)}
          options={ROTATE_BASIS_GROUPS}
          placeholder="Rotate basis"
          compact={compact}
        />
      )}
    />
  );
}

export function LayoutStyleParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.layoutStyle`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-layout-style"
          label="Style"
          value={field.value ?? 'random'}
          onValueChange={(value) => field.onChange(value as LayoutStyle)}
          options={LAYOUT_STYLE_OPTIONS}
          placeholder="Layout style"
          compact={compact}
        />
      )}
    />
  );
}

export function StrokeBasisParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.strokeBasis`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-stroke-basis"
          label="Basis"
          value={field.value ?? 'defined'}
          onValueChange={(value) => field.onChange(value as StrokeBasis)}
          options={STROKE_BASIS_OPTIONS}
          placeholder="Stroke basis"
          compact={compact}
        />
      )}
    />
  );
}

export function LineFormatParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.lineFormat`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-line-format"
          label="Format"
          value={field.value ?? 'percent'}
          onValueChange={(value) => field.onChange(value as LineFormat)}
          options={LINE_FORMAT_OPTIONS}
          placeholder="Line format"
          compact={compact}
        />
      )}
    />
  );
}

export function LineBasisParamField({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.lineBasis`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id="param-line-basis"
          label="Basis"
          value={field.value ?? 'canvasWidth'}
          onValueChange={(value) => field.onChange(value as LineBasis)}
          options={LINE_BASIS_OPTIONS}
          placeholder="Line basis"
          compact={compact}
        />
      )}
    />
  );
}
