import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import type { SketchDraft } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InspectorPanel } from './InspectorPanel';

export function PalettePanel({ paramsPrefix = 'params' }: { paramsPrefix?: 'params' | `layers.${number}.params` }) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <InspectorPanel title="Palette">
      <Controller
        name={`${paramsPrefix}.palette`}
        control={control}
        render={({ field }) => (
          <div className="flex w-full flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {field.value.map((color) => (
                <span
                  key={color}
                  aria-hidden
                  className="size-4 rounded-full ring-1 ring-white/15"
                  style={{ backgroundColor: color }}
                />
              ))}
              <span className="text-xs text-muted-foreground tabular-nums">
                {field.value.length} {field.value.length === 1 ? 'color' : 'colors'}
              </span>
            </div>

            <div className="space-y-2">
              {field.value.map((color, index) => (
                <div key={`${index}-${color}`} className="flex items-center gap-2">
                  <Input
                    type="color"
                    aria-label={`Palette color ${index + 1}`}
                    className="h-8 w-10 shrink-0 px-1"
                    value={color}
                    onChange={(event) => {
                      const next = [...field.value];
                      next[index] = event.target.value;
                      field.onChange(next);
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                    {color}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove palette color ${index + 1}`}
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
              onClick={() => field.onChange([...field.value, '#ffffff'])}
            >
              <PlusIcon data-icon="inline-start" />
              Add color
            </Button>
          </div>
        )}
      />
    </InspectorPanel>
  );
}
