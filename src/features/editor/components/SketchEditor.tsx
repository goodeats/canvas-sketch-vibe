import { useEffect, useMemo, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { sketchDraftSchema, sketchTypes } from '@shared/sketch';
import type { SketchDraft, SketchListItem } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SketchFormFields } from './SketchFormFields';
import { SketchMetadataPopover } from './SketchMetadataPopover';
import { SketchScriptFields } from './SketchScriptFields';

interface SketchEditorProps {
  draft: SketchDraft;
  selectedSketch: SketchListItem | null;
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

  const serializedDraft = useMemo(() => JSON.stringify(draft), [draft]);
  const syncedSerializedDraft = useRef(serializedDraft);
  const displayName = form.watch('name') || 'Untitled Sketch';
  const editorMode = form.watch('editorMode');
  const sketchType = form.watch('type');
  const isPersistedSketch = Boolean(selectedSketch);
  const isSubmitDisabled =
    isSaving ||
    isCreating ||
    (isPersistedSketch && !form.formState.isValid);

  useEffect(() => {
    if (serializedDraft === syncedSerializedDraft.current) {
      return;
    }

    form.reset(draft);
    syncedSerializedDraft.current = serializedDraft;
  }, [draft, form, serializedDraft]);

  useEffect(() => {
    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        const nextSerialized = JSON.stringify(values);
        if (nextSerialized === syncedSerializedDraft.current) {
          return;
        }

        syncedSerializedDraft.current = nextSerialized;
        onDraftChange(values as SketchDraft);
      }
    });

    return unsubscribe;
  }, [form, onDraftChange]);

  return (
    <FormProvider {...form}>
      <form className="flex h-full flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
        <div className="space-y-3 rounded-xl border border-border/70 bg-card/95 p-3">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium" title={displayName}>
              {displayName}
            </p>
            {isPersistedSketch ? (
              <Badge variant="secondary" className="shrink-0" title={sketchTypes[sketchType]?.description}>
                {sketchTypes[sketchType]?.label ?? sketchType}
              </Badge>
            ) : null}
            <Badge variant="outline" className="shrink-0">
              {selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}
            </Badge>
            <SketchMetadataPopover />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onReset}>
              Reset
            </Button>
            {selectedSketch ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRequestRename}
                disabled={isRenaming}
              >
                {isRenaming ? 'Renaming...' : 'Rename'}
              </Button>
            ) : null}
            {selectedSketch ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRequestDuplicate}
                disabled={isDuplicating}
              >
                {isDuplicating ? 'Duplicating...' : 'Duplicate'}
              </Button>
            ) : null}
            {selectedSketch ? (
              <Button type="button" variant="destructive" size="sm" onClick={onRequestDelete}>
                Delete
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              className="ml-auto"
              onClick={form.handleSubmit((values) => {
                if (selectedSketch) {
                  onSave(values);
                  return;
                }

                onCreate(values);
              })}
              disabled={isSubmitDisabled}
            >
              {selectedSketch
                ? (isSaving ? 'Saving...' : 'Save Changes')
                : (isCreating ? 'Creating...' : 'Create Sketch')}
            </Button>
          </div>
        </div>

        {editorMode === 'script' ? (
          <SketchScriptFields />
        ) : (
          <SketchFormFields selectedSketch={selectedSketch} />
        )}
      </form>
    </FormProvider>
  );
}
