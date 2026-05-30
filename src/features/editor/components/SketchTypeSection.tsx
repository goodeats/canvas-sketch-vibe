import { Controller, useFormContext } from 'react-hook-form';
import { sketchTypes } from '@shared/sketch';
import type { SketchDraft, SketchType } from '@shared/sketch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { updateType } from '../model/draftUpdates';

/**
 * Legacy full-card type picker. New sketches use scatter defaults without this card;
 * scene preset switching lives in SketchMetadataPopover (Option A from inspector roadmap).
 */
export function SketchTypeSection() {
  const form = useFormContext<SketchDraft>();

  return (
    <Card className="border-border/70 bg-card/95">
      <CardHeader>
        <CardTitle>Sketch type</CardTitle>
        <CardDescription>
          Pick a base scene. Read each description before choosing — they stay visible here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Controller
          name="type"
          control={form.control}
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={(value) => {
                const nextDraft = updateType(form.getValues(), value as SketchType);
                form.reset(nextDraft);
              }}
              className="gap-3"
              aria-label="Sketch type"
            >
              {(Object.entries(sketchTypes) as [SketchType, (typeof sketchTypes)[SketchType]][]).map(
                ([type, meta]) => {
                  const optionId = `sketch-type-${type}`;
                  const selected = field.value === type;
                  return (
                    <div
                      key={type}
                      className={cn(
                        'flex gap-3 rounded-lg border p-3 transition-colors',
                        'hover:bg-accent/40',
                        selected ? 'border-primary bg-primary/5' : 'border-border'
                      )}
                    >
                      <RadioGroupItem
                        value={type}
                        id={optionId}
                        className="mt-1 shrink-0"
                        aria-describedby={`${optionId}-description`}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Label htmlFor={optionId} className="cursor-pointer text-base font-medium leading-none">
                          {meta.label}
                        </Label>
                        <p
                          id={`${optionId}-description`}
                          className="text-sm leading-relaxed text-muted-foreground"
                        >
                          {meta.description}
                        </p>
                      </div>
                    </div>
                  );
                }
              )}
            </RadioGroup>
          )}
        />
      </CardContent>
    </Card>
  );
}
