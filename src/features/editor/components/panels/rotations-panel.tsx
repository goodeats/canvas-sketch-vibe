import { Controller, useFormContext } from 'react-hook-form';
import type { SketchDraft } from '@shared/sketch';
import { RotationListField } from '@/components/sidebar';
import type { ParamsPath } from './use-param-binding';

export function RotateEntriesEditor({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: ParamsPath;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.rotations`}
      control={control}
      render={({ field }) => (
        <RotationListField
          compact={compact}
          rotations={field.value ?? []}
          onRotationsChange={field.onChange}
        />
      )}
    />
  );
}

/** @deprecated Use RotateEntriesEditor */
export function RotationsPanel() {
  return <RotateEntriesEditor />;
}
