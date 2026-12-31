import { zodResolver } from '@hookform/resolvers/zod';
import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import { sketchDraftSchema, validatePixelSamplingLayers } from '@shared/sketch';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Resolver } from 'react-hook-form';
import { FormProvider, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { EditorActionHandlers } from './editor-action-registry';
import { isStaleDraftEcho } from './sketch-editor-draft-sync';
import { SketchEditorToolbar } from './sketch-editor-toolbar';
import { SketchFormFields } from './sketch-form-fields';
import { SketchJsonFields } from './sketch-json-fields';
import { SketchScriptFields } from './sketch-script-fields';

interface SketchEditorProps {
  draft: SketchDraft;
  isDirty: boolean;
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
  isDirty,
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
  // Parent can re-render with the pre-edit draft after we push an edit up (e.g. isSaving
  // flipping while onDraftChange is still in flight). Remember what we edited away from so
  // that stale echo does not form.reset() over the in-progress value.
  const pendingParentEcho = useRef<string | null>(null);
  const editorMode = form.watch('editorMode');
  const isPersisted = Boolean(selectedSketch);
  const isSubmitDisabled = isSaving || isCreating || (isPersisted && !form.formState.isValid);

  const persistDraft = useCallback((values: SketchDraft, persist: (draft: SketchDraft) => void) => {
    const samplingErrors = validatePixelSamplingLayers(values);
    if (samplingErrors.length > 0) {
      throw new Error(samplingErrors.join(' '));
    }

    persist(values);
  }, []);

  const submitDraft = useCallback(
    (persist: (draft: SketchDraft) => void) => () => {
      void form
        .handleSubmit((values) => persistDraft(values, persist))()
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : 'Save failed.';
          toast.error(message);
        });
    },
    [form, persistDraft]
  );

  const handlers = useMemo<EditorActionHandlers>(
    () => ({
      onReset,
      onRequestRename,
      onRequestDuplicate,
      onRequestDelete,
      onSave: submitDraft(onSave),
      onCreate: submitDraft(onCreate)
    }),
    [onCreate, onRequestDelete, onRequestDuplicate, onRequestRename, onReset, onSave, submitDraft]
  );

  useEffect(() => {
    if (serializedDraft === syncedSerializedDraft.current) {
      pendingParentEcho.current = null;
      return;
    }

    if (isStaleDraftEcho(serializedDraft, pendingParentEcho.current)) {
      return;
    }

    form.reset(draft);
    syncedSerializedDraft.current = serializedDraft;
    pendingParentEcho.current = null;
  }, [draft, form, serializedDraft]);

  useEffect(() => {
    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        const nextSerialized = JSON.stringify(values);
        if (nextSerialized === syncedSerializedDraft.current) {
          return;
        }

        pendingParentEcho.current = syncedSerializedDraft.current;
        syncedSerializedDraft.current = nextSerialized;
        onDraftChange(structuredClone(values as SketchDraft));
      }
    });

    return unsubscribe;
  }, [form, onDraftChange]);

  return (
    <FormProvider {...form}>
      <form className="flex h-full flex-col gap-4" onSubmit={(event) => event.preventDefault()}>
        <SketchEditorToolbar
          handlers={handlers}
          isDirty={isDirty}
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
