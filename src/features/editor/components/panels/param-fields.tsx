import type { SketchDraft, SketchParams } from '@shared/sketch';
import type { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import type { SidebarSelectOption, SidebarSelectOptionGroup } from '@/components/sidebar';
import {
  SidebarColorField,
  SidebarNumberField,
  SidebarPercentField,
  SidebarSelectField
} from '@/components/sidebar';
import type { Input } from '@/components/ui/input';
import type { ParamsPath } from './use-param-binding';

type NumericParamKey = {
  [K in keyof SketchParams]-?: SketchParams[K] extends number ? K : never;
}[keyof SketchParams];

type ColorParamKey = 'backgroundTop' | 'backgroundBottom' | 'accentColor' | 'fillColor' | 'strokeColor';

type SelectParamKey = {
  [K in keyof SketchParams]-?: SketchParams[K] extends string ? K : never;
}[keyof SketchParams];

export type { ParamsPath };

interface ParamFieldBaseProps {
  label: string;
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}

export function ParamNumberField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params',
  inputProps
}: ParamFieldBaseProps & {
  name: NumericParamKey;
  inputProps?: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'id' | 'className'>;
}) {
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

export function ParamPercentField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params',
  min = 0,
  max = 100,
  step = 0.1
}: ParamFieldBaseProps & {
  name: NumericParamKey;
  min?: number;
  max?: number;
  step?: number;
}) {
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

export function ParamColorField({
  name,
  label,
  compact = false,
  paramsPrefix = 'params'
}: ParamFieldBaseProps & {
  name: ColorParamKey;
}) {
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

export function ParamSelectField<K extends SelectParamKey>({
  name,
  label,
  compact = false,
  paramsPrefix = 'params',
  options,
  placeholder
}: ParamFieldBaseProps & {
  name: K;
  options:
    | SidebarSelectOption<SketchParams[K] & string>[]
    | SidebarSelectOptionGroup<SketchParams[K] & string>[];
  placeholder?: string;
}) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${paramsPrefix}-${name}`;

  return (
    <Controller
      name={`${paramsPrefix}.${name}`}
      control={control}
      render={({ field }) => (
        <SidebarSelectField
          id={id}
          label={label}
          value={(field.value ?? '') as SketchParams[K] & string}
          onValueChange={field.onChange}
          options={options}
          placeholder={placeholder}
          compact={compact}
        />
      )}
    />
  );
}

/** @deprecated Use ParamNumberField */
export const NumberParamField = ParamNumberField;
/** @deprecated Use ParamPercentField */
export const PercentParamField = ParamPercentField;
/** @deprecated Use ParamColorField */
export const ColorParamField = ParamColorField;
