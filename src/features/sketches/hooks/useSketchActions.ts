import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { buildSketchDraft } from '@shared/sketch';
import type { SketchDocument, SketchDraft } from '@shared/sketch';
import {
  createSketch,
  deleteSketch,
  duplicateSketch,
  renameSketch,
  updateSketch
} from '../api/sketchClient';
import { toCreateSketchInput, toUpdateSketchInput } from '../model/sketchDraft';

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

interface UseSketchActionsOptions {
  draft: SketchDraft;
  selectedSketch: SketchDocument | null;
  navigate: NavigateFunction;
  setError: Dispatch<SetStateAction<string | null>>;
  setDraft: Dispatch<SetStateAction<SketchDraft>>;
  reloadSketches: () => Promise<SketchDocument[]>;
}

export function useSketchActions({
  draft,
  selectedSketch,
  navigate,
  setError,
  setDraft,
  reloadSketches
}: UseSketchActionsOptions) {
  const [isSaving, setIsSaving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const handleCreate = useCallback(async () => {
    try {
      setIsCreating(true);
      setError(null);
      const created = await createSketch(toCreateSketchInput(draft));
      await reloadSketches();
      navigate(`/sketches/${created.id}`);
      return created;
    } catch (createError) {
      setError(getErrorMessage(createError, 'Failed to create sketch.'));
      throw createError;
    } finally {
      setIsCreating(false);
    }
  }, [draft, navigate, reloadSketches, setError]);

  const handleSave = useCallback(async () => {
    if (!selectedSketch) {
      return null;
    }

    try {
      setIsSaving(true);
      setError(null);
      const updated = await updateSketch(selectedSketch.id, toUpdateSketchInput(draft));
      await reloadSketches();
      navigate(`/sketches/${updated.id}`, { replace: true });
      return updated;
    } catch (saveError) {
      setError(getErrorMessage(saveError, 'Failed to save sketch.'));
      throw saveError;
    } finally {
      setIsSaving(false);
    }
  }, [draft, navigate, reloadSketches, selectedSketch, setError]);

  const handleDelete = useCallback(async () => {
    if (!selectedSketch) {
      return;
    }

    try {
      setError(null);
      await deleteSketch(selectedSketch.id);
      const nextSketches = await reloadSketches();

      if (nextSketches.length > 0) {
        navigate(`/sketches/${nextSketches[0].id}`, { replace: true });
      } else {
        navigate('/', { replace: true });
        setDraft(buildSketchDraft());
      }
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Failed to delete sketch.'));
      throw deleteError;
    }
  }, [navigate, reloadSketches, selectedSketch, setDraft, setError]);

  const handleDuplicate = useCallback(async (name: string) => {
    if (!selectedSketch) {
      return null;
    }

    try {
      setIsDuplicating(true);
      setError(null);
      const duplicated = await duplicateSketch(selectedSketch.id, { name });
      await reloadSketches();
      navigate(`/sketches/${duplicated.id}`);
      return duplicated;
    } catch (duplicateError) {
      setError(getErrorMessage(duplicateError, 'Failed to duplicate sketch.'));
      throw duplicateError;
    } finally {
      setIsDuplicating(false);
    }
  }, [navigate, reloadSketches, selectedSketch, setError]);

  const handleRename = useCallback(async (name: string) => {
    if (!selectedSketch) {
      return null;
    }

    try {
      setIsRenaming(true);
      setError(null);
      const renamed = await renameSketch(selectedSketch.id, { name });
      await reloadSketches();
      navigate(`/sketches/${renamed.id}`, { replace: true });
      return renamed;
    } catch (renameError) {
      setError(getErrorMessage(renameError, 'Failed to rename sketch.'));
      throw renameError;
    } finally {
      setIsRenaming(false);
    }
  }, [navigate, reloadSketches, selectedSketch, setError]);

  return {
    isSaving,
    isCreating,
    isDuplicating,
    isRenaming,
    handleCreate,
    handleSave,
    handleDelete,
    handleDuplicate,
    handleRename
  };
}
