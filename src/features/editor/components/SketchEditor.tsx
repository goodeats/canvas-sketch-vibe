import { useEffect, useMemo } from 'react';
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { sketchTypes } from '@shared/sketch';
import { sketchDraftSchema } from '@shared/sketch';
import type { SketchDocument, SketchDraft, SketchEditorMode, SketchType } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { updateEditorMode, updateType } from '../model/draftUpdates';
import { SketchFormFields } from './SketchFormFields';
import { SketchScriptFields } from './SketchScriptFields';

interface SketchEditorProps {
  draft: SketchDraft;
  selectedSketch: SketchDocument | null;
  isSaving: boolean;
  isCreating: boolean;
  isDuplicating: boolean;
  isRenaming: boolean;
  onDraftChange: (draft: SketchDraft) => void;
  onSave: (draft: SketchDraft) => void;
  onCreate: (draft: SketchDraft) => void;
  onRequestDelete: () => void;
  onRequestDuplicate: () => void;
  onRequestRename: () => void;
  onReset: () => void;
}

export function SketchEditor({
  draft,
  selectedSketch,
  isSaving,
  isCreating,
  isDuplicating,
  isRenaming,
  onDraftChange,
  onSave,
  onCreate,
  onRequestDelete,
  onRequestDuplicate,
  onRequestRename,
  onReset
}: SketchEditorProps) {
  const form = useForm<SketchDraft>({
    resolver: zodResolver(sketchDraftSchema) as Resolver<SketchDraft>,
    defaultValues: draft,
    mode: 'onChange'
  });

  const watchedDraft = useWatch({
    control: form.control
  });

  const serializedDraft = useMemo(() => JSON.stringify(draft), [draft]);

  useEffect(() => {
    const currentValues = form.getValues();
    if (JSON.stringify(currentValues) !== serializedDraft) {
      form.reset(draft);
    }
  }, [draft, form, serializedDraft]);

  useEffect(() => {
    if (watchedDraft) {
      onDraftChange(watchedDraft as SketchDraft);
    }
  }, [onDraftChange, watchedDraft]);

  const editorMode = form.watch('editorMode');

  return (
    <FormProvider {...form}>
      <form className="flex h-full flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
        <Card className="border-border/70 bg-card/95">
          <CardHeader className="gap-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>{selectedSketch ? 'Sketch Inspector' : 'Create Sketch'}</CardTitle>
                  <Badge variant="outline">{selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}</Badge>
                </div>
                <CardDescription>
                  {selectedSketch
                    ? 'Changes update the live preview immediately and save back to the sketch file.'
                    : 'Configure a new sketch, preview it live, and then create the JSON file in the repo.'}
                </CardDescription>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={onReset}>Reset</Button>
                {selectedSketch ? (
                  <Button type="button" variant="outline" onClick={onRequestRename} disabled={isRenaming}>
                    {isRenaming ? 'Renaming...' : 'Rename'}
                  </Button>
                ) : null}
                {selectedSketch ? (
                  <Button type="button" variant="outline" onClick={onRequestDuplicate} disabled={isDuplicating}>
                    {isDuplicating ? 'Duplicating...' : 'Duplicate'}
                  </Button>
                ) : null}
                {selectedSketch ? (
                  <Button type="button" variant="destructive" onClick={onRequestDelete}>
                    Delete
                  </Button>
                ) : null}
                <Button
                  type="button"
                  onClick={form.handleSubmit((values) => {
                    if (selectedSketch) {
                      onSave(values);
                      return;
                    }

                    onCreate(values);
                  })}
                  disabled={isSaving || isCreating || !form.formState.isValid}
                >
                  {selectedSketch ? (isSaving ? 'Saving...' : 'Save Changes') : (isCreating ? 'Creating...' : 'Create Sketch')}
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>Metadata</CardTitle>
            <CardDescription>Set the sketch identity, base type, and authoring mode.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-2">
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
                name="type"
                control={form.control}
                render={({ field }) => (
                  <div className="grid gap-2">
                    <Label htmlFor="sketch-type">Type</Label>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        const nextDraft = updateType(form.getValues(), value as SketchType);
                        form.reset(nextDraft);
                      }}
                    >
                      <SelectTrigger id="sketch-type" className="w-full">
                        <SelectValue placeholder="Select a sketch type" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(sketchTypes).map(([type, meta]) => (
                          <SelectItem key={type} value={type}>
                            {meta.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              />
            </div>

            <Controller
              name="description"
              control={form.control}
              render={({ field }) => (
                <div className="grid gap-2">
                  <Label htmlFor="sketch-description">Description</Label>
                  <Textarea
                    id="sketch-description"
                    rows={3}
                    value={field.value}
                    onChange={field.onChange}
                  />
                </div>
              )}
            />

            <div className="grid gap-2">
              <Label>Editor Mode</Label>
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
                    <TabsList>
                      <TabsTrigger value="form">Form Mode</TabsTrigger>
                      <TabsTrigger value="script">Script Mode</TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
              />
            </div>
          </CardContent>
        </Card>

        {editorMode === 'script' ? (
          <SketchScriptFields />
        ) : (
          <SketchFormFields />
        )}
      </form>
    </FormProvider>
  );
}
