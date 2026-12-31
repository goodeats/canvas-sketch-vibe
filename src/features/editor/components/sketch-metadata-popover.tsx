import type { SketchDraft, SketchEditorMode, SketchType } from '@shared/sketch';
import { sketchTypes } from '@shared/sketch';
import { SettingsIcon } from 'lucide-react';
import { type RefObject, useRef } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { updateEditorMode, updateType } from '../model/draft-updates';

export function SketchMetadataPopover({
  open,
  onOpenChange,
  showTrigger = true,
  anchorRef
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
  /** Stable control to position and restore focus to when opened without a trigger. */
  anchorRef?: RefObject<HTMLElement | null>;
}) {
  const form = useFormContext<SketchDraft>();
  const interactedOutsideRef = useRef(false);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {showTrigger ? (
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Edit sketch metadata">
            <SettingsIcon />
          </Button>
        </PopoverTrigger>
      ) : anchorRef ? (
        <PopoverAnchor virtualRef={anchorRef} />
      ) : null}
      <PopoverContent
        align="end"
        className="w-80"
        onInteractOutside={() => {
          interactedOutsideRef.current = true;
        }}
        onCloseAutoFocus={(event) => {
          if (showTrigger || !anchorRef) {
            return;
          }
          if (interactedOutsideRef.current) {
            interactedOutsideRef.current = false;
            return;
          }
          event.preventDefault();
          anchorRef.current?.focus();
        }}
      >
        <PopoverHeader>
          <PopoverTitle>Sketch metadata</PopoverTitle>
          <PopoverDescription>Name, description, scene preset, and authoring mode.</PopoverDescription>
        </PopoverHeader>

        <div className="space-y-4">
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <div className="grid gap-2">
                <Label htmlFor="sketch-name">Name</Label>
                <Input
                  id="sketch-name"
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.error ? (
                  <p className="text-sm text-destructive">{fieldState.error.message}</p>
                ) : null}
              </div>
            )}
          />

          <Controller
            name="description"
            control={form.control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="sketch-description">Description</Label>
                <Textarea id="sketch-description" rows={3} value={field.value} onChange={field.onChange} />
              </div>
            )}
          />

          <Controller
            name="type"
            control={form.control}
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="sketch-scene-preset">Scene preset</Label>
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    const nextDraft = updateType(form.getValues(), value as SketchType);
                    form.reset(nextDraft);
                  }}
                >
                  <SelectTrigger id="sketch-scene-preset" className="w-full">
                    <SelectValue placeholder="Choose a scene preset" />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.entries(sketchTypes) as [SketchType, (typeof sketchTypes)[SketchType]][]).map(
                      ([type, meta]) => (
                        <SelectItem key={type} value={type}>
                          {meta.label}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {sketchTypes[field.value as SketchType]?.description}
                </p>
              </div>
            )}
          />

          <div className="grid gap-2">
            <Label>Editor mode</Label>
            <Controller
              name="editorMode"
              control={form.control}
              render={({ field }) => (
                <Tabs
                  value={field.value}
                  onValueChange={(value) => {
                    const nextDraft = updateEditorMode(form.getValues(), value as SketchEditorMode);
                    form.reset(nextDraft);
                  }}
                >
                  <TabsList className="w-full">
                    <TabsTrigger value="form" className="flex-1">
                      Form
                    </TabsTrigger>
                    <TabsTrigger value="script" className="flex-1">
                      Script
                    </TabsTrigger>
                    <TabsTrigger value="json" className="flex-1">
                      JSON
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              )}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
