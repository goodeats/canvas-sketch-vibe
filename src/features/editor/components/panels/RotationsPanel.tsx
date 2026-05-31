import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import type { SketchDraft } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InspectorPanel } from './InspectorPanel';

export function RotationsPanel() {
  const { control } = useFormContext<SketchDraft>();

  return (
    <InspectorPanel title="Rotations">
      <Controller
        name="params.rotations"
        control={control}
        render={({ field }) => (
          <div className="flex w-full flex-col gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              {field.value.length} {field.value.length === 1 ? 'angle' : 'angles'}
            </span>

            <div className="space-y-2">
              {field.value.map((degrees, index) => (
                <div key={`${index}-${degrees}`} className="flex items-center gap-2">
                  <Input
                    type="number"
                    aria-label={`Rotation angle ${index + 1}`}
                    className="h-8 w-20 shrink-0"
                    step={1}
                    value={degrees}
                    onChange={(event) => {
                      const next = [...field.value];
                      next[index] = Number(event.target.value);
                      field.onChange(next);
                    }}
                  />
                  <span className="min-w-0 flex-1 text-xs text-muted-foreground">°</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove rotation angle ${index + 1}`}
                    disabled={field.value.length <= 1}
                    onClick={() => {
                      field.onChange(field.value.filter((_, itemIndex) => itemIndex !== index));
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => field.onChange([...field.value, 0])}
            >
              <PlusIcon data-icon="inline-start" />
              Add angle
            </Button>
          </div>
        )}
      />
    </InspectorPanel>
  );
}
