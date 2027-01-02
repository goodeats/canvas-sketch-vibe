import { zodResolver } from '@hookform/resolvers/zod';
import type { SketchDocument, SketchDraft, SketchListItem } from '@shared/sketch';
import { sketchDraftSchema, validatePixelSamplingLayers } from '@shared/sketch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Resolver } from 'react-hook-form';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { NumericForm } from '@/components/ui/number-input';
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
  isSavingAsTemplate: boolean;
  onDraftChange: (draft: SketchDraft, name?: string) => void;
  onSave: (draft: SketchDraft) => void;
  onCreate: (draft: SketchDraft) => void;
  onRequestDelete: () => void;
  onRequestDuplicate: () => void;
  onRequestRename: () => void;
  onRequestSaveAsTemplate: EditorActionHandlers['onRequestSaveAsTemplate'];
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
  isSavingAsTemplate,
  onDraftChange,
  onSave,
  onCreate,
  onRequestDelete,
  onRequestDuplicate,
  onRequestRename,
  onRequestSaveAsTemplate,
  onReset
}: SketchEditorProps) {
  const [nameMount, setNameMount] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setNameMount(document.getElementById('sketch-header-name'));
  }, []);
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
  const formRef = useRef<HTMLFormElement>(null);
  const [errorCount, setErrorCount] = useState(0);
  const updateErrors = useCallback((delta: number) => setErrorCount((n) => n + delta), []);
  const isSubmitDisabled = isSaving || isCreating;

  const persistDraft = useCallback((values: SketchDraft, persist: (draft: SketchDraft) => void) => {
    const samplingErrors = validatePixelSamplingLayers(values);
    if (samplingErrors.length > 0) {
      throw new Error(samplingErrors.join(' '));
    }

    persist(values);
  }, []);

  const submitDraft = useCallback(
    (persist: (draft: SketchDraft) => void) => () => {
      const invalid = formRef.current?.querySelector<HTMLInputElement>('input[data-number-input]:invalid');
      if (invalid || errorCount) {
        invalid?.focus();
        toast.error('Correct the highlighted field before saving.');
        return;
      }
      void form
        .handleSubmit(
          (values) => persistDraft(values, persist),
          () => toast.error('Check the sketch settings before saving.')
        )()
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : 'Save failed.';
          toast.error(message);
        });
    },
    [form, persistDraft, errorCount]
  );

  const handlers = useMemo<EditorActionHandlers>(
    () => ({
      onReset,
      onRequestRename,
      onRequestSaveAsTemplate,
      onRequestDuplicate,
      onRequestDelete,
      onSave: submitDraft(onSave),
      onCreate: submitDraft(onCreate)
    }),
    [
      onCreate,
      onRequestDelete,
      onRequestDuplicate,
      onRequestRename,
      onRequestSaveAsTemplate,
      onReset,
      onSave,
      submitDraft
    ]
  );

  useEffect(() => {
    if (serializedDraft === syncedSerializedDraft.current) {
      pendingParentEcho.current = null;
      return;
    }

    if (isStaleDraftEcho(serializedDraft, pendingParentEcho.current)) {
      return;
    }

    syncedSerializedDraft.current = serializedDraft;
    form.reset(draft);
    pendingParentEcho.current = null;
  }, [draft, form, serializedDraft]);

  useEffect(() => {
    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: ({ values, name }) => {
        const nextSerialized = JSON.stringify(values);
        if (nextSerialized === syncedSerializedDraft.current) {
          return;
        }

        pendingParentEcho.current = syncedSerializedDraft.current;
        syncedSerializedDraft.current = nextSerialized;
        onDraftChange(structuredClone(values as SketchDraft), name);
      }
    });

    return unsubscribe;
  }, [form, onDraftChange]);

  return (
    <FormProvider {...form}>
      <NumericForm.Provider value={updateErrors}>
        <form
          ref={formRef}
          className="flex h-full flex-col gap-4 [&_.h-7:has([data-number-message])]:h-auto"
          onSubmit={(event) => event.preventDefault()}
        >
          {nameMount &&
            createPortal(
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Input
                    aria-label="Sketch name"
                    placeholder="Untitled Sketch"
                    className="min-w-0 text-base font-semibold"
                    value={field.value}
                    onChange={field.onChange}
                    aria-invalid={fieldState.invalid}
                  />
                )}
              />,
              nameMount
            )}
          <SketchEditorToolbar
            handlers={handlers}
            isDirty={isDirty || errorCount > 0}
            isCreating={isCreating}
            isDuplicating={isDuplicating}
            isPersisted={isPersisted}
            isRenaming={isRenaming}
            isSaving={isSaving}
            isSavingAsTemplate={isSavingAsTemplate}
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
      </NumericForm.Provider>
    </FormProvider>
  );
}
