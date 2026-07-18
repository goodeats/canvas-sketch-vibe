import type { ReactNode } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import type { SketchDraft } from '@shared/sketch';
import { PaletteDesignPanel } from '@/components/sidebar';
import type { ParamsPath } from './use-param-binding';

export function PalettePanel({
  paramsPrefix = 'params',
  inheritToggle
}: {
  paramsPrefix?: ParamsPath;
  inheritToggle?: ReactNode;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.palette`}
      control={control}
      render={({ field }) => (
        <PaletteDesignPanel
          palette={field.value ?? []}
          onPaletteChange={field.onChange}
          inheritToggle={inheritToggle}
        />
      )}
    />
  );
}
