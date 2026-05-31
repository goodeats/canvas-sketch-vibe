import type { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import type { SketchDraft, SketchParams } from '@shared/sketch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type NumericParamKey = {
  [K in keyof SketchParams]: SketchParams[K] extends number ? K : never;
}[keyof SketchParams];

type ColorParamKey = {
  [K in keyof SketchParams]: SketchParams[K] extends string ? K : never;
}[keyof SketchParams];

interface NumberParamFieldProps {
  name: NumericParamKey;
  label: string;
  compact?: boolean;
  inputProps?: ComponentProps<typeof Input>;
}

export function NumberParamField({
  name,
  label,
  compact = false,
  inputProps
}: NumberParamFieldProps) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${name}`;

  return (
    <Controller
      name={`params.${name}`}
      control={control}
      render={({ field }) => (
        <div className={compact ? 'flex items-center gap-1.5' : 'grid gap-2'}>
          <Label htmlFor={id} className={compact ? 'shrink-0 text-xs text-muted-foreground' : undefined}>
            {label}
          </Label>
          <Input
            id={id}
            className={compact ? 'h-8 w-20' : undefined}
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
}

export function ColorParamField({ name, label, compact = false }: ColorParamFieldProps) {
  const { control } = useFormContext<SketchDraft>();
  const id = `param-${name}`;

  return (
    <Controller
      name={`params.${name}`}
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

export function PaletteParamField() {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name="params.palette"
      control={control}
      render={({ field }) => (
        <div className="grid gap-2">
          <Label htmlFor="param-palette">Palette</Label>
          <Textarea
            id="param-palette"
            rows={3}
            value={Array.isArray(field.value) ? field.value.join(', ') : ''}
            onChange={(event) =>
              field.onChange(
                event.target.value
                  .split(',')
                  .map((entry) => entry.trim())
                  .filter(Boolean)
              )
            }
          />
          <p className="text-xs text-muted-foreground">Separate colors with commas.</p>
        </div>
      )}
    />
  );
}
