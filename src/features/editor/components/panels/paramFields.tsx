import type { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { fillBases, layoutStyles, rotateBases, sizeBases, sizeFormats } from '@shared/sketch';
import type { FillBasis, LayoutStyle, RotateBasis, SizeBasis, SizeFormat, SketchDraft, SketchParams } from '@shared/sketch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';

type NumericParamKey = {
  [K in keyof SketchParams]: SketchParams[K] extends number ? K : never;
}[keyof SketchParams];

type ColorParamKey = 'backgroundTop' | 'backgroundBottom' | 'accentColor' | 'fillColor';

type ParamsPath = 'params' | `layers.${number}.params`;

interface NumberParamFieldProps {
  name: NumericParamKey;
  label: string;
  compact?: boolean;
  paramsPrefix?: ParamsPath;
  inputProps?: ComponentProps<typeof Input>;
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
        <div className={compact ? 'flex items-center gap-1.5' : 'grid gap-2'}>
          <Label htmlFor={id} className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}>
            {label}
          </Label>
          <Input
            id={id}
            className={compact ? 'h-8 w-16' : undefined}
            value={field.value}
            onChange={(event) => field.onChange(Number(event.target.value))}
            {...inputProps}
          />
        </div>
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
        <div className={compact ? 'flex items-center gap-1.5' : 'grid gap-2'}>
          <Label htmlFor={id} className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}>
            {label}
          </Label>
          <Input
            id={id}
            type="color"
            className={compact ? 'h-8 w-10 shrink-0 px-1' : 'h-10'}
            value={field.value}
            onChange={field.onChange}
          />
        </div>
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
        <div className={compact ? 'flex min-w-0 flex-1 items-center gap-1.5' : 'grid gap-2'}>
          <Label
            htmlFor="param-fill-basis"
            className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
          >
            Basis
          </Label>
          <Select
            value={field.value}
            onValueChange={(value) => field.onChange(value as FillBasis)}
          >
            <SelectTrigger id="param-fill-basis" className={compact ? 'h-8 min-w-0 flex-1' : 'w-full'}>
              <SelectValue placeholder="Fill basis" />
            </SelectTrigger>
            <SelectContent>
              {(Object.entries(fillBases) as [FillBasis, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
        <div className={compact ? 'flex min-w-0 flex-1 items-center gap-1.5' : 'grid gap-2'}>
          <Label
            htmlFor="param-size-format"
            className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
          >
            Format
          </Label>
          <Select
            value={field.value}
            onValueChange={(value) => field.onChange(value as SizeFormat)}
          >
            <SelectTrigger id="param-size-format" className={compact ? 'h-8 min-w-0 flex-1' : 'w-full'}>
              <SelectValue placeholder="Size format" />
            </SelectTrigger>
            <SelectContent>
              {(Object.entries(sizeFormats) as [SizeFormat, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
        <div className={compact ? 'flex min-w-0 flex-1 items-center gap-1.5' : 'grid gap-2'}>
          <Label
            htmlFor="param-size-basis"
            className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
          >
            Basis
          </Label>
          <Select
            value={field.value}
            onValueChange={(value) => field.onChange(value as SizeBasis)}
          >
            <SelectTrigger id="param-size-basis" className={compact ? 'h-8 min-w-0 flex-1' : 'w-full'}>
              <SelectValue placeholder="Size basis" />
            </SelectTrigger>
            <SelectContent>
              {(Object.entries(sizeBases) as [SizeBasis, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    />
  );
}

const ROTATE_BASIS_GROUPS: { label: string; values: RotateBasis[] }[] = [
  { label: 'Angle', values: ['defined', 'random'] },
  { label: 'Compass', values: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] },
  { label: 'Rotation list', values: ['visibleRandom', 'visibleLoop', 'visibleLoopReverse'] }
];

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
        <div className={compact ? 'flex min-w-0 flex-1 items-center gap-1.5' : 'grid gap-2'}>
          <Label
            htmlFor="param-rotate-basis"
            className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
          >
            Basis
          </Label>
          <Select
            value={field.value}
            onValueChange={(value) => field.onChange(value as RotateBasis)}
          >
            <SelectTrigger id="param-rotate-basis" className={compact ? 'h-8 min-w-0 flex-1 text-xs' : 'w-full'}>
              <SelectValue placeholder="Rotate basis" />
            </SelectTrigger>
            <SelectContent>
              {ROTATE_BASIS_GROUPS.map((group) => (
                <SelectGroup key={group.label}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.values.map((value) => (
                    <SelectItem key={value} value={value}>
                      {rotateBases[value]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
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
        <div className={compact ? 'flex min-w-0 flex-1 items-center gap-1.5' : 'grid gap-2'}>
          <Label
            htmlFor="param-layout-style"
            className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}
          >
            Style
          </Label>
          <Select
            value={field.value}
            onValueChange={(value) => field.onChange(value as LayoutStyle)}
          >
            <SelectTrigger id="param-layout-style" className={compact ? 'h-8 min-w-0 flex-1' : 'w-full'}>
              <SelectValue placeholder="Layout style" />
            </SelectTrigger>
            <SelectContent>
              {(Object.entries(layoutStyles) as [LayoutStyle, string][]).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    />
  );
}
