import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { NavigateFunction } from 'react-router-dom';
import { buildSketchDraft } from '@shared/sketch';
import type { SketchDocument, SketchDraft } from '@shared/sketch';
import {
  createSketch,
  deleteSketch,
  duplicateSketch,
  fetchSketches,
  renameSketch,
  updateSketch
} from '../api/sketchClient';
import { sketchQueryKeys } from '../api/queryKeys';
import { toCreateSketchInput, toUpdateSketchInput } from '../model/sketchDraft';

interface UseSketchActionsOptions {
  selectedSketch: SketchDocument | null;
  navigate: NavigateFunction;
  setDraft: (draft: SketchDraft) => void;
}

export function useSketchActions({
  selectedSketch,
  navigate,
  setDraft
}: UseSketchActionsOptions) {
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: async (draft: SketchDraft) => createSketch(toCreateSketchInput(draft)),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: sketchQueryKeys.all });
      navigate(`/sketches/${created.id}`);
    }
  });

  const saveMutation = useMutation({
    mutationFn: async (draft: SketchDraft) => {
      if (!selectedSketch) {
        return null;
      }

      return updateSketch(selectedSketch.id, toUpdateSketchInput(draft));
    },
    onSuccess: async (updated) => {
      if (!updated) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: sketchQueryKeys.all });
      navigate(`/sketches/${updated.id}`, { replace: true });
    }
  });

  const handleDelete = useCallback(async () => {
    if (!selectedSketch) {
      return;
    }

    await deleteSketch(selectedSketch.id);
    await queryClient.invalidateQueries({ queryKey: sketchQueryKeys.all });
    const nextSketches = await queryClient.fetchQuery({
      queryKey: sketchQueryKeys.all,
      queryFn: fetchSketches
    });

    if (nextSketches.length > 0) {
      navigate(`/sketches/${nextSketches[0].id}`, { replace: true });
    } else {
      navigate('/', { replace: true });
      setDraft(buildSketchDraft());
    }
  }, [navigate, queryClient, selectedSketch, setDraft]);

  const duplicateMutation = useMutation({
    mutationFn: async (name: string) => {
      if (!selectedSketch) {
        return null;
      }

      return duplicateSketch(selectedSketch.id, { name });
    },
    onSuccess: async (duplicated) => {
      if (!duplicated) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: sketchQueryKeys.all });
      navigate(`/sketches/${duplicated.id}`);
    }
  });

  const renameMutation = useMutation({
    mutationFn: async (name: string) => {
      if (!selectedSketch) {
        return null;
      }

      return renameSketch(selectedSketch.id, { name });
    },
    onSuccess: async (renamed) => {
      if (!renamed) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: sketchQueryKeys.all });
      navigate(`/sketches/${renamed.id}`, { replace: true });
    }
  });

  return {
    isSaving: saveMutation.isPending,
    isCreating: createMutation.isPending,
    isDuplicating: duplicateMutation.isPending,
    isRenaming: renameMutation.isPending,
    handleCreate: createMutation.mutateAsync,
    handleSave: saveMutation.mutateAsync,
    handleDelete,
    handleDuplicate: duplicateMutation.mutateAsync,
    handleRename: renameMutation.mutateAsync
  };
}
