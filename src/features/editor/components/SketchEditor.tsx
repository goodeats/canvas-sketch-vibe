import { useCallback, useEffect, useMemo, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { sketchDraftSchema, validatePixelSamplingLayers } from '@shared/sketch';
import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import type { EditorActionHandlers } from './editorActionRegistry';
import { SketchEditorToolbar } from './SketchEditorToolbar';
import { SketchFormFields } from './SketchFormFields';
import { SketchJsonFields } from './SketchJsonFields';
import { SketchScriptFields } from './SketchScriptFields';

interface SketchEditorProps {
  draft: SketchDraft;
  /** Draft merged with persisted id/timestamps — matches preview and on-disk shape. */
  previewSketch: SketchDocument;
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
  previewSketch,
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
  const isPersisted = Boolean(selectedSketch);
  const isSubmitDisabled =
    isSaving ||
    isCreating ||
    (isPersisted && !form.formState.isValid);

  const persistDraft = useCallback(
    (values: SketchDraft, persist: (draft: SketchDraft) => void) => {
      const samplingErrors = validatePixelSamplingLayers(values);
      if (samplingErrors.length > 0) {
        throw new Error(samplingErrors.join(' '));
      }

      persist(values);
    },
    []
  );

  const handlers = useMemo<EditorActionHandlers>(
    () => ({
      onReset,
      onRequestRename,
      onRequestDuplicate,
      onRequestDelete,
      onSave: form.handleSubmit((values) => persistDraft(values, onSave)),
      onCreate: form.handleSubmit((values) => persistDraft(values, onCreate))
    }),
    [form, onCreate, onRequestDelete, onRequestDuplicate, onRequestRename, onReset, onSave, persistDraft]
  );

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
        <SketchEditorToolbar
          displayName={displayName}
          handlers={handlers}
          isCreating={isCreating}
          isDuplicating={isDuplicating}
          isPersisted={isPersisted}
          isRenaming={isRenaming}
          isSaving={isSaving}
          isSubmitDisabled={isSubmitDisabled}
          selectedSketch={selectedSketch}
        />

        {editorMode === 'script' ? (
          <SketchScriptFields />
        ) : editorMode === 'json' ? (
          <SketchJsonFields previewSketch={previewSketch} />
        ) : (
          <SketchFormFields previewSketch={previewSketch} persistedSketch={selectedSketch} />
        )}
      </form>
    </FormProvider>
  );
}
