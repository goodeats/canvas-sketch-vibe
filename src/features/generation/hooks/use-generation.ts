import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  UpdatePromptLibraryItemInput
} from '@shared/generation';
import {
  deletePromptLibraryItem,
  fetchGenerationCatalog,
  fetchGenerationCredits,
  fetchPromptLibrary,
  generateImage,
  updatePromptLibraryItem
} from '../api/generation-client';
import { generationQueryKeys } from '../api/query-keys';

export function useGenerationCatalog() {
  return useQuery({
    queryKey: generationQueryKeys.catalog(),
    queryFn: fetchGenerationCatalog,
    staleTime: 60_000
  });
}

export function useGenerationCredits(enabled = true) {
  return useQuery({
    queryKey: generationQueryKeys.credits(),
    queryFn: fetchGenerationCredits,
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000
  });
}

export function usePromptLibrary() {
  return useQuery({
    queryKey: generationQueryKeys.library(),
    queryFn: fetchPromptLibrary,
    staleTime: 5_000
  });
}

export function useGenerateImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: GenerateImageRequest) => generateImage(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: generationQueryKeys.library() });
    }
  });
}

export function useUpdatePromptLibraryItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePromptLibraryItemInput }) =>
      updatePromptLibraryItem(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: generationQueryKeys.library() });
    }
  });
}

export function useDeletePromptLibraryItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deletePromptLibraryItem(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: generationQueryKeys.library() });
    }
  });
}

export type { GenerateImageResponse };
